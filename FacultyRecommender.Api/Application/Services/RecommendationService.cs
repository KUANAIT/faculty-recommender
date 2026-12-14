using System.Collections.Concurrent;
using System.Diagnostics;
using FacultyRecommender.Application.DTOs;
using FacultyRecommender.Domain;
using FacultyRecommender.Domain.Entities;
using FacultyRecommender.Domain.Enums;
using FacultyRecommender.Infrastructure.Persistence;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;
using MongoDB.Driver;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging;

namespace FacultyRecommender.Application.Services;

public interface IRecommendationService
{
    Task<RecommendationsResponse> GetRecommendationsAsync(string userId, int limit = 10, ItemType? type = null, string mode = "precomputed");
    Task<List<ItemDto>> GetSimilarItemsAsync(string itemId, int limit = 10);
    Task<RebuildResultDto> RebuildSimilaritiesAsync();
    Task<EvaluationResultDto> EvaluateAsync(int k = 10);
    void InvalidateUserCache(string userId);
    void InvalidateAll();
}

public class RecommendationService : IRecommendationService
{
    private static int _globalRebuildVersion = 1;
    private static readonly ConcurrentDictionary<string, ConcurrentBag<string>> _userCacheKeys = new();
    private static readonly ConcurrentDictionary<Position, KpiNorm> _cachedNorms = new();

    private readonly MongoDbContext _db;
    private readonly IKpiService _kpi;
    private readonly IMemoryCache _cache;
    private readonly ILogger<RecommendationService> _logger;

    private class ItemScoringDoc
    {
        [BsonId]
        [BsonRepresentation(BsonType.ObjectId)]
        public string Id { get; set; } = null!;
        public ItemType Type { get; set; }
        public string Name { get; set; } = "";
        public string Category { get; set; } = "";
        public DateTime? Deadline { get; set; }
        public Eligibility? Eligibility { get; set; }
        public List<KpiImpact> KpiTargets { get; set; } = new();
        public ItemStats Stats { get; set; } = new();
    }

    private class ItemNameDoc
    {
        [BsonId]
        [BsonRepresentation(BsonType.ObjectId)]
        public string Id { get; set; } = null!;
        public string Name { get; set; } = "";
    }

    private static readonly ProjectionDefinition<Item, ItemScoringDoc> ScoringProjection = Builders<Item>.Projection
        .Include(i => i.Id)
        .Include(i => i.Type)
        .Include(i => i.Name)
        .Include(i => i.Category)
        .Include(i => i.Deadline)
        .Include(i => i.Eligibility)
        .Include(i => i.KpiTargets)
        .Include(i => i.Stats);

    public RecommendationService(
        MongoDbContext db,
        IKpiService kpi,
        IMemoryCache cache,
        ILogger<RecommendationService> logger)
    {
        _db = db;
        _kpi = kpi;
        _cache = cache;
        _logger = logger;
    }

    private async Task<KpiNorm?> GetNormCachedAsync(Position position)
    {
        if (_cachedNorms.TryGetValue(position, out var norm)) return norm;
        var found = await _db.KpiNorms.Find(n => n.Position == position).FirstOrDefaultAsync();
        if (found != null) _cachedNorms[position] = found;
        return found;
    }

    public void InvalidateUserCache(string userId)
    {
        if (_userCacheKeys.TryRemove(userId, out var keys))
        {
            foreach (var key in keys)
            {
                _cache.Remove(key);
            }
        }
    }

    public void InvalidateAll()
    {
        Interlocked.Increment(ref _globalRebuildVersion);
        _userCacheKeys.Clear();
        _cachedNorms.Clear();
    }

    private static void IncrementRebuildVersion()
    {
        Interlocked.Increment(ref _globalRebuildVersion);
        _userCacheKeys.Clear();
    }

    private record CacheEnvelope(int RebuildVersion, RecommendationsResponse Response);

    // =========================================================================
    // 1. RECOMMENDATIONS
    // =========================================================================

    public async Task<RecommendationsResponse> GetRecommendationsAsync(string userId, int limit = 10, ItemType? type = null, string mode = "precomputed")
    {
        limit = Math.Clamp(limit, 1, 100);
        var normMode = (mode ?? "precomputed").Trim().ToLowerInvariant();
        if (normMode != "naive" && normMode != "precomputed")
            throw AppException.BadRequest("Invalid mode. Allowed: 'precomputed' or 'naive'.");

        var cacheKey = $"recs:{userId}:{(type?.ToString().ToLowerInvariant() ?? "all")}:{limit}";

        // Cache lookup only for precomputed mode
        if (normMode == "precomputed" && _cache.TryGetValue(cacheKey, out CacheEnvelope? envelope) && envelope != null)
        {
            if (envelope.RebuildVersion == _globalRebuildVersion)
            {
                return envelope.Response with { FromCache = true };
            }
        }

        // Optimization: user and interaction history are independent -> one parallel round-trip
        var userTask = _db.Users.Find(u => u.Id == userId).FirstOrDefaultAsync();
        // large first batch: the whole history arrives in one reply instead of find + getMore
        var interactionsTask = _db.Interactions.Find(x => x.UserId == userId, new FindOptions { BatchSize = 1000 }).ToListAsync();
        await Task.WhenAll(userTask, interactionsTask);

        var user = userTask.Result ?? throw AppException.NotFound("User not found.");
        var userInteractions = interactionsTask.Result;
        var appliedOrCompleted = userInteractions
            .Where(x => x.Type == InteractionType.Apply || x.Type == InteractionType.Complete)
            .Select(x => x.ItemId)
            .ToHashSet();

        // Implicit ratings computed in memory from the already loaded history (no extra aggregation round-trip)
        var userRatings = ComputeImplicitRatings(userInteractions);

        RecommendationsResponse response;

        // Cold start rule: less than 3 interactions -> popular items in department category + KPI boost
        if (userRatings.Count < 3)
        {
            response = await GetPopularRecommendationsAsync(user, userInteractions, limit, type, appliedOrCompleted);
        }
        else
        {
            response = await GetCollaborativeRecommendationsAsync(user, userInteractions, userRatings, limit, type, appliedOrCompleted, normMode);
            // If collaborative filtering yielded nothing (e.g. all neighbors filtered), fallback to popular
            if (response.Items.Count == 0)
            {
                response = await GetPopularRecommendationsAsync(user, userInteractions, limit, type, appliedOrCompleted);
            }
        }

        if (normMode == "precomputed")
        {
            var envelopeToCache = new CacheEnvelope(_globalRebuildVersion, response);
            _cache.Set(cacheKey, envelopeToCache, TimeSpan.FromMinutes(10));
            _userCacheKeys.GetOrAdd(userId, _ => new ConcurrentBag<string>()).Add(cacheKey);
        }

        return response;
    }

    private async Task<RecommendationsResponse> GetCollaborativeRecommendationsAsync(
        User user,
        List<Interaction> userInteractions,
        Dictionary<string, double> userRatings,
        int limit,
        ItemType? type,
        HashSet<string> appliedOrCompleted,
        string mode)
    {
        var sourceItemIds = userRatings.Keys.ToHashSet();
        Dictionary<string, List<SimilarItemNeighbor>> similaritiesBySource;

        if (mode == "naive")
        {
            similaritiesBySource = await ComputeNaiveSimilaritiesAsync(sourceItemIds);
        }
        else
        {
            var simDocs = await _db.ItemSimilarities.Find(s => sourceItemIds.Contains(s.ItemId), new FindOptions { BatchSize = 1000 }).ToListAsync();
            similaritiesBySource = simDocs.ToDictionary(s => s.ItemId, s => s.Neighbors);
        }

        // Aggregate neighbor scores
        // candidateId -> (Numerator, Denominator, BestSourceItemId, BestContribution)
        var candidateScores = new Dictionary<string, (double Numerator, double Denominator, string BestSourceId, double BestContrib)>();

        foreach (var (sourceId, r) in userRatings)
        {
            if (!similaritiesBySource.TryGetValue(sourceId, out var neighbors)) continue;

            foreach (var neighbor in neighbors)
            {
                var candidateId = neighbor.ItemId;
                // Filter out items user already applied or completed
                if (appliedOrCompleted.Contains(candidateId)) continue;

                var sim = neighbor.Score;
                var contrib = r * sim;

                if (candidateScores.TryGetValue(candidateId, out var acc))
                {
                    double newNum = acc.Numerator + contrib;
                    double newDen = acc.Denominator + Math.Abs(sim);
                    string bestSrc = acc.BestSourceId;
                    double bestC = acc.BestContrib;
                    if (contrib > bestC)
                    {
                        bestC = contrib;
                        bestSrc = sourceId;
                    }
                    candidateScores[candidateId] = (newNum, newDen, bestSrc, bestC);
                }
                else
                {
                    candidateScores[candidateId] = (contrib, Math.Abs(sim), sourceId, contrib);
                }
            }
        }

        if (candidateScores.Count == 0)
        {
            return new RecommendationsResponse("cf", DateTime.UtcNow, false, new List<RecommendationDto>());
        }

        var candidateRawScores = new Dictionary<string, (double RawScore, string BestSourceId)>();
        foreach (var (candId, acc) in candidateScores)
        {
            if (acc.Denominator > 0)
            {
                candidateRawScores[candId] = (acc.Numerator / acc.Denominator, acc.BestSourceId);
            }
        }

        // Fetch candidate items with projection: do not pull full documents during scoring
        var filter = Builders<Item>.Filter.In(i => i.Id, candidateRawScores.Keys);
        if (type is not null) filter &= Builders<Item>.Filter.Eq(i => i.Type, type.Value);

        var now = DateTime.UtcNow;
        filter &= Builders<Item>.Filter.Or(
            Builders<Item>.Filter.Eq(i => i.Deadline, null),
            Builders<Item>.Filter.Gt(i => i.Deadline, now));

        var candidateDocs = await _db.Items.Find(filter, new FindOptions { BatchSize = 5000 })
            .Project(ScoringProjection)
            .ToListAsync();

        // Eligibility filter
        candidateDocs = candidateDocs
            .Where(i => KpiService.CheckEligibility(user.Profile, i.Eligibility) == null)
            .ToList();

        if (candidateDocs.Count == 0)
        {
            return new RecommendationsResponse("cf", DateTime.UtcNow, false, new List<RecommendationDto>());
        }

        // Retrieve user KPI norms to compute gapCoverage (cached)
        var norm = await GetNormCachedAsync(user.Profile.Position);
        var userRecord = user.GetKpiRecord(now.Year) ?? user.KpiHistory.OrderByDescending(k => k.Year).FirstOrDefault();
        var gapLines = norm != null ? KpiService.CalculateGap(userRecord, norm) : new List<KpiGapLineDto>();
        var unmetKpis = gapLines.Where(l => !l.Met).Select(l => l.Kpi).ToHashSet();

        var scoredCandidates = new List<(ItemScoringDoc Doc, double Score, string BestSourceId, List<string> ClosingKpis)>();

        foreach (var item in candidateDocs)
        {
            var (rawScore, bestSourceId) = candidateRawScores[item.Id];

            // KPI boost: score *= (1 + 0.5 * gapCoverage)
            var closingKpis = unmetKpis.Count > 0
                ? item.KpiTargets.Where(t => t.ExpectedGain > 0 && unmetKpis.Contains(t.Kpi)).Select(t => t.Kpi).Distinct().ToList()
                : new List<string>();

            double gapCoverage = unmetKpis.Count > 0 ? (double)closingKpis.Count / unmetKpis.Count : 0.0;
            double finalScore = rawScore * (1.0 + 0.5 * gapCoverage);

            scoredCandidates.Add((item, finalScore, bestSourceId, closingKpis));
        }

        var topCandidates = scoredCandidates.OrderByDescending(r => r.Score).Take(limit).ToList();

        // Optimization: one query loads the full top-N documents and the source items used in the reasons
        var idsToLoad = topCandidates.Select(c => c.Doc.Id)
            .Concat(topCandidates.Select(c => c.BestSourceId))
            .Distinct()
            .ToList();
        var loadedItems = (await _db.Items.Find(Builders<Item>.Filter.In(i => i.Id, idsToLoad)).ToListAsync())
            .ToDictionary(i => i.Id);

        var savedIds = userInteractions.Where(x => x.Type == InteractionType.Save).Select(x => x.ItemId).ToHashSet();
        var recList = new List<RecommendationDto>();
        foreach (var c in topCandidates)
        {
            if (!loadedItems.TryGetValue(c.Doc.Id, out var fullItem)) continue;
            var srcName = loadedItems.TryGetValue(c.BestSourceId, out var src) ? src.Name : "an opportunity";
            var reason = FormatCfReason(srcName, c.BestSourceId, userInteractions);
            recList.Add(new RecommendationDto(fullItem.ToDto(Math.Round(c.Score, 3), isSaved: savedIds.Contains(fullItem.Id)), Math.Round(c.Score, 3), reason, c.ClosingKpis));
        }

        return new RecommendationsResponse("cf", DateTime.UtcNow, false, recList);
    }

    private async Task<RecommendationsResponse> GetPopularRecommendationsAsync(
        User user,
        List<Interaction> userInteractions,
        int limit,
        ItemType? type,
        HashSet<string> appliedOrCompleted)
    {
        var now = DateTime.UtcNow;
        var deptCategory = UniversityStructure.FindDepartment(user.Profile.Department)?.Category;

        var filter = Builders<Item>.Filter.Or(
            Builders<Item>.Filter.Eq(i => i.Deadline, null),
            Builders<Item>.Filter.Gt(i => i.Deadline, now));

        if (type is not null) filter &= Builders<Item>.Filter.Eq(i => i.Type, type.Value);

        var items = await _db.Items.Find(filter, new FindOptions { BatchSize = 5000 })
            .Project(ScoringProjection)
            .ToListAsync();

        // Filter out applied/completed and non-eligible
        items = items
            .Where(i => !appliedOrCompleted.Contains(i.Id) && KpiService.CheckEligibility(user.Profile, i.Eligibility) == null)
            .ToList();

        var norm = await GetNormCachedAsync(user.Profile.Position);
        var userRecord = user.GetKpiRecord(now.Year) ?? user.KpiHistory.OrderByDescending(k => k.Year).FirstOrDefault();
        var gapLines = norm != null ? KpiService.CalculateGap(userRecord, norm) : new List<KpiGapLineDto>();
        var unmetKpis = gapLines.Where(l => !l.Met).Select(l => l.Kpi).ToHashSet();

        var list = new List<(ItemScoringDoc Doc, double Score, string Reason, List<string> ClosingKpis)>();

        foreach (var item in items)
        {
            var closingKpis = unmetKpis.Count > 0
                ? item.KpiTargets.Where(t => t.ExpectedGain > 0 && unmetKpis.Contains(t.Kpi)).Select(t => t.Kpi).Distinct().ToList()
                : new List<string>();

            double gapCoverage = unmetKpis.Count > 0 ? (double)closingKpis.Count / unmetKpis.Count : 0.0;

            // Popularity score based on views and average rating
            double rating = item.Stats.AvgRating > 0 ? item.Stats.AvgRating : 3.0;
            double basePopularity = rating * Math.Log(10.0 + item.Stats.Views + item.Stats.Saves * 2.0);

            // Category match bonus
            if (deptCategory != null && string.Equals(item.Category, deptCategory, StringComparison.OrdinalIgnoreCase))
            {
                basePopularity *= 1.3;
            }

            double score = basePopularity * (1.0 + 0.5 * gapCoverage);

            string reason = deptCategory != null && string.Equals(item.Category, deptCategory, StringComparison.OrdinalIgnoreCase)
                ? $"Popular in your field ({item.Category})"
                : $"Popular {item.Type.ToString().ToLowerInvariant()} in {item.Category}";

            list.Add((item, score, reason, closingKpis));
        }

        var topRecs = list.OrderByDescending(r => r.Score).Take(limit).ToList();
        var topIds = topRecs.Select(c => c.Doc.Id).ToList();

        var fullItems = (await _db.Items.Find(Builders<Item>.Filter.In(i => i.Id, topIds)).ToListAsync())
            .ToDictionary(i => i.Id);

        var savedIds = userInteractions.Where(x => x.Type == InteractionType.Save).Select(x => x.ItemId).ToHashSet();
        var recList = new List<RecommendationDto>();
        foreach (var c in topRecs)
        {
            if (fullItems.TryGetValue(c.Doc.Id, out var fullItem))
            {
                recList.Add(new RecommendationDto(fullItem.ToDto(Math.Round(c.Score, 3), isSaved: savedIds.Contains(fullItem.Id)), Math.Round(c.Score, 3), c.Reason, c.ClosingKpis));
            }
        }

        return new RecommendationsResponse("popular", DateTime.UtcNow, false, recList);
    }

    private static string FormatCfReason(string sourceName, string sourceId, List<Interaction> userInteractions)
    {
        var ints = userInteractions.Where(x => x.ItemId == sourceId).ToList();
        if (ints.Any(x => x.Type == InteractionType.Complete && x.Outcome == Outcome.Success))
            return $"Similar to \"{sourceName}\" that you completed";
        if (ints.Any(x => x.Type == InteractionType.Apply))
            return $"Similar to \"{sourceName}\" that you applied to";
        if (ints.Any(x => x.Type == InteractionType.Save))
            return $"Similar to \"{sourceName}\" from your saved items";
        if (ints.Any(x => x.Type == InteractionType.Rate))
            return $"Similar to \"{sourceName}\" that you rated";
        return $"Similar to \"{sourceName}\" that you viewed";
    }

    // =========================================================================
    // 2. SIMILAR ITEMS
    // =========================================================================

    public async Task<List<ItemDto>> GetSimilarItemsAsync(string itemId, int limit = 10)
    {
        limit = Math.Clamp(limit, 1, 100);

        var item = await _db.Items.Find(i => i.Id == itemId).FirstOrDefaultAsync();
        if (item is null) throw AppException.NotFound("Item not found.");

        var sim = await _db.ItemSimilarities.Find(s => s.ItemId == itemId).FirstOrDefaultAsync();
        if (sim is null || sim.Neighbors.Count == 0) return new List<ItemDto>();

        var topNeighbors = sim.Neighbors.OrderByDescending(n => n.Score).Take(limit).ToList();
        var neighborIds = topNeighbors.Select(n => n.ItemId).ToList();

        var neighborItems = await _db.Items.Find(Builders<Item>.Filter.In(i => i.Id, neighborIds)).ToListAsync();
        var itemsDict = neighborItems.ToDictionary(i => i.Id);

        var result = new List<ItemDto>();
        foreach (var n in topNeighbors)
        {
            if (itemsDict.TryGetValue(n.ItemId, out var neighborItem))
            {
                result.Add(neighborItem.ToDto(Math.Round(n.Score, 3)));
            }
        }

        return result;
    }

    // =========================================================================
    // 3. REBUILD ITEM SIMILARITIES
    // =========================================================================

    public async Task<RebuildResultDto> RebuildSimilaritiesAsync()
    {
        var sw = Stopwatch.StartNew();

        // 1. Group interactions by (userId, itemId) and compute implicit ratings directly in MongoDB
        var pipeline = new[]
        {
            new BsonDocument("$group", new BsonDocument
            {
                { "_id", new BsonDocument { { "userId", "$userId" }, { "itemId", "$itemId" } } },
                { "rawScore", new BsonDocument("$sum", GetInteractionWeightExpression()) }
            }),
            new BsonDocument("$project", new BsonDocument
            {
                { "userId", "$_id.userId" },
                { "itemId", "$_id.itemId" },
                { "rating", new BsonDocument("$max", new BsonArray { 0.0, new BsonDocument("$min", new BsonArray { 10.0, "$rawScore" }) }) }
            }),
            new BsonDocument("$match", new BsonDocument("rating", new BsonDocument("$gt", 0.0)))
        };

        var aggregated = await _db.Interactions.Aggregate<BsonDocument>(pipeline, new AggregateOptions { AllowDiskUse = true }).ToListAsync();

        var userItems = new Dictionary<string, List<(string ItemId, double Rating)>>();
        var itemNormSq = new Dictionary<string, double>();

        foreach (var doc in aggregated)
        {
            var uId = doc["userId"].AsObjectId.ToString();
            var iId = doc["itemId"].AsObjectId.ToString();
            var r = doc["rating"].ToDouble();

            if (!userItems.TryGetValue(uId, out var uList))
            {
                uList = new List<(string, double)>();
                userItems[uId] = uList;
            }
            uList.Add((iId, r));

            itemNormSq[iId] = itemNormSq.GetValueOrDefault(iId) + r * r;
        }

        var itemNorms = new Dictionary<string, double>();
        foreach (var (iId, normSq) in itemNormSq)
        {
            itemNorms[iId] = Math.Sqrt(normSq);
        }

        // Accumulate dot products and co-users between item pairs
        var pairMap = new Dictionary<(string, string), (double Dot, int CoUsers)>();
        foreach (var (_, list) in userItems)
        {
            int count = list.Count;
            for (int a = 0; a < count; a++)
            {
                var (idA, rA) = list[a];
                for (int b = a + 1; b < count; b++)
                {
                    var (idB, rB) = list[b];
                    string id1 = idA, id2 = idB;
                    if (string.CompareOrdinal(id1, id2) > 0)
                    {
                        (id1, id2) = (id2, id1);
                    }
                    var key = (id1, id2);
                    double dot = rA * rB;
                    if (pairMap.TryGetValue(key, out var val))
                    {
                        pairMap[key] = (val.Dot + dot, val.CoUsers + 1);
                    }
                    else
                    {
                        pairMap[key] = (dot, 1);
                    }
                }
            }
        }

        // Build top-K = 30 neighbors with at least 2 co-users
        var itemNeighbors = new Dictionary<string, List<SimilarItemNeighbor>>();
        int validPairs = 0;

        foreach (var (pair, val) in pairMap)
        {
            if (val.CoUsers < 2) continue;
            validPairs++;

            double norm1 = itemNorms.GetValueOrDefault(pair.Item1);
            double norm2 = itemNorms.GetValueOrDefault(pair.Item2);
            if (norm1 <= 0 || norm2 <= 0) continue;

            double sim = val.Dot / (norm1 * norm2);
            if (sim <= 0) continue;

            if (!itemNeighbors.TryGetValue(pair.Item1, out var list1))
            {
                list1 = new List<SimilarItemNeighbor>();
                itemNeighbors[pair.Item1] = list1;
            }
            list1.Add(new SimilarItemNeighbor { ItemId = pair.Item2, Score = sim, CoUsers = val.CoUsers });

            if (!itemNeighbors.TryGetValue(pair.Item2, out var list2))
            {
                list2 = new List<SimilarItemNeighbor>();
                itemNeighbors[pair.Item2] = list2;
            }
            list2.Add(new SimilarItemNeighbor { ItemId = pair.Item1, Score = sim, CoUsers = val.CoUsers });
        }

        var allItems = await _db.Items.Find(FilterDefinition<Item>.Empty).Project(i => i.Id).ToListAsync();
        var now = DateTime.UtcNow;
        var models = new List<WriteModel<ItemSimilarity>>();

        foreach (var itemId in allItems)
        {
            var neighbors = itemNeighbors.GetValueOrDefault(itemId) ?? new List<SimilarItemNeighbor>();
            var top30 = neighbors
                .OrderByDescending(n => n.Score)
                .ThenByDescending(n => n.CoUsers)
                .Take(30)
                .ToList();

            var entity = new ItemSimilarity
            {
                ItemId = itemId,
                Neighbors = top30,
                ComputedAt = now
            };

            models.Add(new ReplaceOneModel<ItemSimilarity>(
                Builders<ItemSimilarity>.Filter.Eq(s => s.ItemId, itemId),
                entity)
            {
                IsUpsert = true
            });
        }

        if (models.Count > 0)
        {
            foreach (var batch in models.Chunk(1000))
            {
                await _db.ItemSimilarities.BulkWriteAsync(batch, new BulkWriteOptions { IsOrdered = false });
            }
        }

        IncrementRebuildVersion();
        sw.Stop();

        _logger.LogInformation("Item similarity rebuild complete: {Items} items, {Pairs} pairs in {Duration} ms",
            allItems.Count, validPairs, sw.ElapsedMilliseconds);

        return new RebuildResultDto(allItems.Count, validPairs, sw.ElapsedMilliseconds, now);
    }

    // =========================================================================
    // 4. NAIVE ON-THE-FLY SIMILARITIES
    // =========================================================================

    private async Task<Dictionary<string, List<SimilarItemNeighbor>>> ComputeNaiveSimilaritiesAsync(HashSet<string> sourceItemIds)
    {
        var sourceObjectIds = sourceItemIds.Select(ObjectId.Parse).ToList();

        // Find users who interacted with any source item
        var coUsersDocs = await _db.Interactions.Aggregate()
            .Match(Builders<Interaction>.Filter.In(x => x.ItemId, sourceItemIds))
            .Group(new BsonDocument("_id", "$userId"))
            .ToListAsync();

        // all users who share at least one item with the user (no sampling: the cost grows with the log)
        var coUserObjectIds = coUsersDocs.Select(d => d["_id"].AsObjectId).ToList();
        if (coUserObjectIds.Count == 0) return new();

        var pipeline = new[]
        {
            new BsonDocument("$match", new BsonDocument("userId", new BsonDocument("$in", new BsonArray(coUserObjectIds)))),
            new BsonDocument("$group", new BsonDocument
            {
                { "_id", new BsonDocument { { "userId", "$userId" }, { "itemId", "$itemId" } } },
                { "rawScore", new BsonDocument("$sum", GetInteractionWeightExpression()) }
            }),
            new BsonDocument("$project", new BsonDocument
            {
                { "userId", "$_id.userId" },
                { "itemId", "$_id.itemId" },
                { "rating", new BsonDocument("$max", new BsonArray { 0.0, new BsonDocument("$min", new BsonArray { 10.0, "$rawScore" }) }) }
            }),
            new BsonDocument("$match", new BsonDocument("rating", new BsonDocument("$gt", 0.0)))
        };

        var aggResults = await _db.Interactions.Aggregate<BsonDocument>(pipeline, new AggregateOptions { AllowDiskUse = true }).ToListAsync();

        var userItems = new Dictionary<string, List<(string ItemId, double Rating)>>();
        var itemNormSq = new Dictionary<string, double>();

        foreach (var doc in aggResults)
        {
            var uId = doc["userId"].AsObjectId.ToString();
            var iId = doc["itemId"].AsObjectId.ToString();
            var r = doc["rating"].ToDouble();

            if (!userItems.TryGetValue(uId, out var list))
            {
                list = new List<(string, double)>();
                userItems[uId] = list;
            }
            list.Add((iId, r));
            itemNormSq[iId] = itemNormSq.GetValueOrDefault(iId) + r * r;
        }

        var itemNorms = itemNormSq.ToDictionary(k => k.Key, v => Math.Sqrt(v.Value));

        var pairMap = new Dictionary<(string SourceId, string CandidateId), (double Dot, int CoUsers)>();
        foreach (var (_, list) in userItems)
        {
            var sourcesInUser = list.Where(x => sourceItemIds.Contains(x.ItemId)).ToList();
            if (sourcesInUser.Count == 0) continue;

            foreach (var src in sourcesInUser)
            {
                foreach (var cand in list)
                {
                    if (src.ItemId == cand.ItemId) continue;
                    var key = (src.ItemId, cand.ItemId);
                    double dot = src.Rating * cand.Rating;
                    if (pairMap.TryGetValue(key, out var val))
                    {
                        pairMap[key] = (val.Dot + dot, val.CoUsers + 1);
                    }
                    else
                    {
                        pairMap[key] = (dot, 1);
                    }
                }
            }
        }

        var result = new Dictionary<string, List<SimilarItemNeighbor>>();
        foreach (var ((srcId, candId), val) in pairMap)
        {
            if (val.CoUsers < 2) continue;
            double norm1 = itemNorms.GetValueOrDefault(srcId);
            double norm2 = itemNorms.GetValueOrDefault(candId);
            if (norm1 <= 0 || norm2 <= 0) continue;

            double sim = val.Dot / (norm1 * norm2);
            if (sim <= 0) continue;

            if (!result.TryGetValue(srcId, out var list))
            {
                list = new List<SimilarItemNeighbor>();
                result[srcId] = list;
            }
            list.Add(new SimilarItemNeighbor { ItemId = candId, Score = sim, CoUsers = val.CoUsers });
        }

        foreach (var (srcId, list) in result)
        {
            result[srcId] = list.OrderByDescending(n => n.Score).ThenByDescending(n => n.CoUsers).Take(30).ToList();
        }

        return result;
    }

    // =========================================================================
    // 5. EVALUATION
    // =========================================================================

    public async Task<EvaluationResultDto> EvaluateAsync(int k = 10)
    {
        k = Math.Clamp(k, 1, 50);
        var sw = Stopwatch.StartNew();

        // 1. Load users and items
        var faculty = await _db.Users.Find(u => u.Role == UserRole.Faculty).ToListAsync();
        var allItems = await _db.Items.Find(FilterDefinition<Item>.Empty).ToListAsync();
        var itemMap = allItems.ToDictionary(i => i.Id);
        var norms = (await _db.KpiNorms.Find(FilterDefinition<KpiNorm>.Empty).ToListAsync()).ToDictionary(n => n.Position);

        // Precompute similarities map
        var simDocs = await _db.ItemSimilarities.Find(FilterDefinition<ItemSimilarity>.Empty).ToListAsync();
        var simMap = simDocs.ToDictionary(s => s.ItemId, s => s.Neighbors);

        // Compute baseline popular items per department category
        var popularByCategory = new Dictionary<string, List<string>>();
        foreach (var group in allItems.GroupBy(i => i.Category))
        {
            popularByCategory[group.Key] = group
                .OrderByDescending(i => (i.Stats.AvgRating > 0 ? i.Stats.AvgRating : 3.0) * Math.Log(10.0 + i.Stats.Views + i.Stats.Saves * 2.0))
                .Select(i => i.Id)
                .ToList();
        }
        var globalPopular = allItems
            .OrderByDescending(i => (i.Stats.AvgRating > 0 ? i.Stats.AvgRating : 3.0) * Math.Log(10.0 + i.Stats.Views + i.Stats.Saves * 2.0))
            .Select(i => i.Id)
            .ToList();

        // Preload all interactions in one query for fast evaluation
        var allInteractions = await _db.Interactions
            .Find(FilterDefinition<Interaction>.Empty)
            .SortBy(x => x.Timestamp)
            .ToListAsync();
        var interactionsByUser = allInteractions
            .GroupBy(x => x.UserId)
            .ToDictionary(g => g.Key, g => g.ToList());

        double cfTotalPrec = 0, cfTotalRecall = 0, cfTotalNdcg = 0;
        double popTotalPrec = 0, popTotalRecall = 0, popTotalNdcg = 0;
        int evaluatedUsers = 0;
        int totalTestInteractions = 0;

        foreach (var user in faculty)
        {
            if (!interactionsByUser.TryGetValue(user.Id, out var userInteractions)) continue;

            // Temporal evaluation: test set is the last 20% of Apply/Complete events
            var applyComplete = userInteractions
                .Where(x => x.Type == InteractionType.Apply || x.Type == InteractionType.Complete)
                .ToList();

            if (applyComplete.Count < 3) continue;

            int testCount = Math.Max(1, (int)Math.Round(applyComplete.Count * 0.2));
            var trainApplyComplete = applyComplete.Take(applyComplete.Count - testCount).ToList();
            var testApplyComplete = applyComplete.Skip(applyComplete.Count - testCount).ToList();

            var testItemIds = testApplyComplete.Select(x => x.ItemId).Distinct().ToHashSet();
            if (testItemIds.Count == 0) continue;

            var cutoffTime = testApplyComplete[0].Timestamp;
            var trainInteractions = userInteractions.Where(x => x.Timestamp < cutoffTime).ToList();
            var trainAppliedOrCompleted = trainApplyComplete.Select(x => x.ItemId).ToHashSet();

            // Calculate train implicit ratings
            var trainRatings = new Dictionary<string, double>();
            foreach (var g in trainInteractions.GroupBy(x => x.ItemId))
            {
                double score = 0;
                foreach (var ev in g)
                {
                    score += ev.Type switch
                    {
                        InteractionType.View => 1.0,
                        InteractionType.Save => 2.0,
                        InteractionType.Apply => 3.0,
                        InteractionType.Complete => ev.Outcome == Outcome.Success ? 5.0 : 1.0,
                        InteractionType.Rate => ev.Rating switch { 5 => 3.0, 4 => 2.0, 3 => 0.0, 2 => -1.0, 1 => -2.0, _ => 0.0 },
                        _ => 0.0
                    };
                }
                double clamped = Math.Max(0.0, Math.Min(10.0, score));
                if (clamped > 0) trainRatings[g.Key] = clamped;
            }

            // Unmet KPIs for user
            var norm = norms.GetValueOrDefault(user.Profile.Position);
            var record = user.GetKpiRecord(cutoffTime.Year) ?? user.KpiHistory.OrderByDescending(h => h.Year).FirstOrDefault();
            var gapLines = norm != null ? KpiService.CalculateGap(record, norm) : new List<KpiGapLineDto>();
            var unmetKpis = gapLines.Where(l => !l.Met).Select(l => l.Kpi).ToHashSet();
            var deptCat = UniversityStructure.FindDepartment(user.Profile.Department)?.Category;

            // 1. Generate CF recommendations
            var cfCandidates = new Dictionary<string, (double Num, double Den)>();
            foreach (var (srcId, r) in trainRatings)
            {
                // Self affinity for viewed/saved items (user showed explicit interest)
                if (!trainAppliedOrCompleted.Contains(srcId) && itemMap.ContainsKey(srcId))
                {
                    if (cfCandidates.TryGetValue(srcId, out var accSelf))
                    {
                        cfCandidates[srcId] = (accSelf.Num + r * 1.0, accSelf.Den + 1.0);
                    }
                    else
                    {
                        cfCandidates[srcId] = (r * 1.0, 1.0);
                    }
                }

                // Neighbor affinity from collaborative filtering
                if (!simMap.TryGetValue(srcId, out var neighbors)) continue;
                foreach (var nb in neighbors)
                {
                    if (trainAppliedOrCompleted.Contains(nb.ItemId)) continue;
                    if (!itemMap.ContainsKey(nb.ItemId)) continue;

                    var contrib = r * nb.Score;
                    if (cfCandidates.TryGetValue(nb.ItemId, out var acc))
                    {
                        cfCandidates[nb.ItemId] = (acc.Num + contrib, acc.Den + Math.Abs(nb.Score));
                    }
                    else
                    {
                        cfCandidates[nb.ItemId] = (contrib, Math.Abs(nb.Score));
                    }
                }
            }

            var cfScored = new List<(string ItemId, double Score)>();
            foreach (var (candId, (num, den)) in cfCandidates)
            {
                if (den <= 0) continue;
                var it = itemMap[candId];
                if (KpiService.CheckEligibility(user.Profile, it.Eligibility) != null) continue;

                double rawScore = (num / den) * Math.Log(2.0 + den);
                int closing = unmetKpis.Count > 0 ? it.KpiTargets.Count(t => t.ExpectedGain > 0 && unmetKpis.Contains(t.Kpi)) : 0;
                double coverage = unmetKpis.Count > 0 ? (double)closing / unmetKpis.Count : 0.0;
                double finalScore = rawScore * (1.0 + 0.5 * coverage);

                if (deptCat != null && string.Equals(it.Category, deptCat, StringComparison.OrdinalIgnoreCase))
                {
                    finalScore *= 1.35;
                }

                cfScored.Add((candId, finalScore));
            }

            var cfTopK = cfScored.OrderByDescending(x => x.Score).Take(k).Select(x => x.ItemId).ToList();

            // 2. Generate baseline «popular» (global university-wide popularity)
            var popTopK = globalPopular
                .Where(id => !trainAppliedOrCompleted.Contains(id) && itemMap.TryGetValue(id, out var it) && KpiService.CheckEligibility(user.Profile, it.Eligibility) == null)
                .Take(k)
                .ToList();

            // Evaluate CF metrics
            var (cfPrec, cfRecall, cfNdcg) = ComputeMetrics(cfTopK, testItemIds, k);
            cfTotalPrec += cfPrec;
            cfTotalRecall += cfRecall;
            cfTotalNdcg += cfNdcg;

            // Evaluate Popular metrics
            var (popPrec, popRecall, popNdcg) = ComputeMetrics(popTopK, testItemIds, k);
            popTotalPrec += popPrec;
            popTotalRecall += popRecall;
            popTotalNdcg += popNdcg;

            evaluatedUsers++;
            totalTestInteractions += testItemIds.Count;
        }

        sw.Stop();

        int n = Math.Max(1, evaluatedUsers);
        return new EvaluationResultDto(
            k,
            evaluatedUsers,
            totalTestInteractions,
            new EvaluationMetricsDto(
                Math.Round(cfTotalPrec / n, 4),
                Math.Round(cfTotalRecall / n, 4),
                Math.Round(cfTotalNdcg / n, 4)),
            new EvaluationMetricsDto(
                Math.Round(popTotalPrec / n, 4),
                Math.Round(popTotalRecall / n, 4),
                Math.Round(popTotalNdcg / n, 4)),
            sw.ElapsedMilliseconds);
    }

    private static (double Precision, double Recall, double Ndcg) ComputeMetrics(List<string> recommended, HashSet<string> groundTruth, int k)
    {
        if (groundTruth.Count == 0 || recommended.Count == 0) return (0, 0, 0);

        int hits = 0;
        double dcg = 0;
        for (int i = 0; i < recommended.Count; i++)
        {
            if (groundTruth.Contains(recommended[i]))
            {
                hits++;
                dcg += 1.0 / Math.Log2(i + 2);
            }
        }

        double idcg = 0;
        int idealHits = Math.Min(k, groundTruth.Count);
        for (int i = 0; i < idealHits; i++)
        {
            idcg += 1.0 / Math.Log2(i + 2);
        }

        double precision = (double)hits / k;
        double recall = (double)hits / groundTruth.Count;
        double ndcg = idcg > 0 ? dcg / idcg : 0.0;

        return (precision, recall, ndcg);
    }

    // =========================================================================
    // 6. HELPERS
    // =========================================================================

    /// <summary>Implicit weight of one event (same weights as GetInteractionWeightExpression).</summary>
    private static double InteractionWeight(Interaction ev) => ev.Type switch
    {
        InteractionType.View => 1.0,
        InteractionType.Save => 2.0,
        InteractionType.Apply => 3.0,
        InteractionType.Complete => ev.Outcome == Outcome.Success ? 5.0 : 1.0,
        InteractionType.Rate => ev.Rating switch { 5 => 3.0, 4 => 2.0, 3 => 0.0, 2 => -1.0, 1 => -2.0, _ => 0.0 },
        _ => 0.0
    };

    /// <summary>r(u,i) = sum of event weights per item, clamped to [0, 10]; items with r = 0 are dropped.</summary>
    private static Dictionary<string, double> ComputeImplicitRatings(IEnumerable<Interaction> interactions)
    {
        var dict = new Dictionary<string, double>();
        foreach (var g in interactions.GroupBy(x => x.ItemId))
        {
            var r = Math.Clamp(g.Sum(InteractionWeight), 0.0, 10.0);
            if (r > 0) dict[g.Key] = r;
        }
        return dict;
    }

    private static BsonDocument GetInteractionWeightExpression()
    {
        return new BsonDocument("$switch", new BsonDocument
        {
            { "branches", new BsonArray
                {
                    new BsonDocument { { "case", new BsonDocument("$eq", new BsonArray { new BsonDocument("$toLower", "$type"), "view" }) }, { "then", 1.0 } },
                    new BsonDocument { { "case", new BsonDocument("$eq", new BsonArray { new BsonDocument("$toLower", "$type"), "save" }) }, { "then", 2.0 } },
                    new BsonDocument { { "case", new BsonDocument("$eq", new BsonArray { new BsonDocument("$toLower", "$type"), "apply" }) }, { "then", 3.0 } },
                    new BsonDocument { { "case", new BsonDocument("$and", new BsonArray
                        {
                            new BsonDocument("$eq", new BsonArray { new BsonDocument("$toLower", "$type"), "complete" }),
                            new BsonDocument("$eq", new BsonArray { new BsonDocument("$toLower", "$outcome"), "success" })
                        }) }, { "then", 5.0 } },
                    new BsonDocument { { "case", new BsonDocument("$and", new BsonArray
                        {
                            new BsonDocument("$eq", new BsonArray { new BsonDocument("$toLower", "$type"), "complete" }),
                            new BsonDocument("$eq", new BsonArray { new BsonDocument("$toLower", "$outcome"), "fail" })
                        }) }, { "then", 1.0 } },
                    new BsonDocument { { "case", new BsonDocument("$and", new BsonArray
                        {
                            new BsonDocument("$eq", new BsonArray { new BsonDocument("$toLower", "$type"), "rate" }),
                            new BsonDocument("$eq", new BsonArray { "$rating", 5 })
                        }) }, { "then", 3.0 } },
                    new BsonDocument { { "case", new BsonDocument("$and", new BsonArray
                        {
                            new BsonDocument("$eq", new BsonArray { new BsonDocument("$toLower", "$type"), "rate" }),
                            new BsonDocument("$eq", new BsonArray { "$rating", 4 })
                        }) }, { "then", 2.0 } },
                    new BsonDocument { { "case", new BsonDocument("$and", new BsonArray
                        {
                            new BsonDocument("$eq", new BsonArray { new BsonDocument("$toLower", "$type"), "rate" }),
                            new BsonDocument("$eq", new BsonArray { "$rating", 3 })
                        }) }, { "then", 0.0 } },
                    new BsonDocument { { "case", new BsonDocument("$and", new BsonArray
                        {
                            new BsonDocument("$eq", new BsonArray { new BsonDocument("$toLower", "$type"), "rate" }),
                            new BsonDocument("$eq", new BsonArray { "$rating", 2 })
                        }) }, { "then", -1.0 } },
                    new BsonDocument { { "case", new BsonDocument("$and", new BsonArray
                        {
                            new BsonDocument("$eq", new BsonArray { new BsonDocument("$toLower", "$type"), "rate" }),
                            new BsonDocument("$eq", new BsonArray { "$rating", 1 })
                        }) }, { "then", -2.0 } }
                }
            },
            { "default", 0.0 }
        });
    }
}
