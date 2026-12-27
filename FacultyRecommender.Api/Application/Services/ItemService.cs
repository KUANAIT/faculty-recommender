using FacultyRecommender.Application.DTOs;
using FacultyRecommender.Domain;
using FacultyRecommender.Domain.Entities;
using FacultyRecommender.Domain.Enums;
using FacultyRecommender.Infrastructure.Persistence;
using MongoDB.Bson;
using MongoDB.Bson.Serialization;
using MongoDB.Driver;
using System.Text.RegularExpressions;

namespace FacultyRecommender.Application.Services;

public interface IItemService
{
    Task<PagedResult<ItemDto>> ListAsync(ItemType? type, string? category, int page, int pageSize);
    Task<PagedResult<ItemDto>> SearchAsync(ItemSearchQuery query, string? userId, CancellationToken cancellationToken = default);

    /// <summary>Returns the item; for a logged-in user a view is recorded.</summary>
    Task<ItemDto> GetAsync(string id, string? userId);

    Task<ItemStatisticsDto> GetStatisticsAsync(string id);
    Task<ItemDto> CreateAsync(UpsertItemRequest request);
    Task<ItemDto> UpdateAsync(string id, UpsertItemRequest request);

    /// <summary>Deletes the item. Interactions are kept as historical behaviour data.</summary>
    Task DeleteAsync(string id);

    /// <summary>Rebuilds the denormalized stats of all items from the interaction log.</summary>
    Task RecalculateStatsAsync();
}

public class ItemService : IItemService
{
    private static readonly FilterDefinitionBuilder<Item> F = Builders<Item>.Filter;

    private readonly MongoDbContext _db;
    private readonly IInteractionService _interactions;

    public ItemService(MongoDbContext db, IInteractionService interactions)
    {
        _db = db;
        _interactions = interactions;
    }

    // ---------------- read ----------------

    public async Task<PagedResult<ItemDto>> ListAsync(ItemType? type, string? category, int page, int pageSize)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var filter = F.Empty;
        if (type is not null) filter &= F.Eq(i => i.Type, type.Value);
        if (category is not null) filter &= F.Eq(i => i.Category, category);

        var total = await _db.Items.CountDocumentsAsync(filter);
        var items = await _db.Items.Find(filter)                   // ix_type_category_created
            .SortByDescending(i => i.CreatedAt)
            .Skip((page - 1) * pageSize).Limit(pageSize)
            .ToListAsync();

        return new PagedResult<ItemDto>(items.Select(i => i.ToDto()).ToList(), page, pageSize, total);
    }

    public async Task<PagedResult<ItemDto>> SearchAsync(ItemSearchQuery q, string? userId, CancellationToken cancellationToken = default)
    {
        if (q.Kpi is not null && !KpiKeys.IsValid(q.Kpi))
            throw AppException.BadRequest($"Unknown KPI '{q.Kpi}'. Allowed: {string.Join(", ", KpiKeys.All)}.");
        if (q.Quartile is not null && !JournalQuartiles.IsValid(q.Quartile))
            throw AppException.BadRequest("Quartile must be one of: Q1, Q2, Q3, Q4.");

        var text = string.IsNullOrWhiteSpace(q.Q) ? null : q.Q.Trim();
        var filter = F.Empty;

        if (q.Type is not null) filter &= F.Eq(i => i.Type, q.Type.Value);                   // ix_type_category_created
        if (q.Category is not null) filter &= F.Eq(i => i.Category, q.Category);
        if (q.Kpi is not null) filter &= F.Eq("kpiTargets.kpi", q.Kpi);                      // ix_kpiTargets_kpi
        if (q.Quartile is not null) filter &= F.Eq("journal.quartile", q.Quartile.ToUpperInvariant());   // ix_journal_quartile
        if (q.MaxCost is not null) filter &= F.Or(F.Eq(i => i.Cost, null), F.Lte(i => i.Cost, q.MaxCost));
        if (q.OpenOnly) filter &= F.Or(F.Eq(i => i.Deadline, null), F.Gt(i => i.Deadline, DateTime.UtcNow)); // ix_deadline

        if (q.EligibleOnly)
        {
            if (userId is null) throw AppException.Unauthorized("eligibleOnly=true requires a Bearer token.");
            var user = await _db.Users.Find(u => u.Id == userId).FirstOrDefaultAsync()
                       ?? throw AppException.NotFound("User not found.");
            filter &= F.Or(F.Eq("eligibility.minPositionRank", BsonNull.Value),
                F.Lte("eligibility.minPositionRank", (int)user.Profile.Position));
            filter &= F.Or(F.Eq("eligibility.minYearsOfExperience", BsonNull.Value),
                F.Lte("eligibility.minYearsOfExperience", user.Profile.YearsOfExperience));
        }

        var sort = q.Sort ?? (text is null ? ItemSortBy.Newest : ItemSortBy.Relevance);
        if (sort == ItemSortBy.Relevance && text is null) sort = ItemSortBy.Newest;

        long total = 0;
        if (text is not null)
        {
            var fullText = filter & F.Text(text);                                            // tx_name_description_tags
            total = await _db.Items.CountDocumentsAsync(fullText, cancellationToken: cancellationToken);
            if (total > 0)
            {
                filter = fullText;
            }
            else
            {
                // $text matches whole words only, so "mach" finds nothing while the user is still typing "machine".
                filter &= WordsStartWith(text);
                text = null;
                if (sort == ItemSortBy.Relevance) sort = ItemSortBy.Popularity;
            }
        }
        if (text is null) total = await _db.Items.CountDocumentsAsync(filter, cancellationToken: cancellationToken);

        if (sort == ItemSortBy.Deadline)
            return await SearchByDeadlineAsync(filter, text is not null, q.Page, q.PageSize, total, cancellationToken);

        var skip = (q.Page - 1) * q.PageSize;

        if (text is null)
        {
            var items = await _db.Items.Find(filter).Sort(SortBy(sort)).Skip(skip).Limit(q.PageSize).ToListAsync(cancellationToken);
            return new PagedResult<ItemDto>(items.Select(i => i.ToDto()).ToList(), q.Page, q.PageSize, total);
        }

        // text search: return the relevance score next to each document
        var docs = await _db.Items.Find(filter)
            .Project<BsonDocument>(Builders<Item>.Projection.MetaTextScore("score"))
            .Sort(sort == ItemSortBy.Relevance ? Builders<Item>.Sort.MetaTextScore("score") : SortBy(sort))
            .Skip(skip).Limit(q.PageSize)
            .ToListAsync(cancellationToken);

        var hits = docs.Select(d => BsonSerializer.Deserialize<Item>(d).ToDto(d["score"].ToDouble())).ToList();
        return new PagedResult<ItemDto>(hits, q.Page, q.PageSize, total);
    }

    /// <summary>Every word of the query must start a word in the name, category, tags or description.</summary>
    private static FilterDefinition<Item> WordsStartWith(string text) =>
        F.And(text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries).Select(word =>
        {
            var pattern = new BsonRegularExpression(@"(^|[^\p{L}\p{N}])" + Regex.Escape(word), "i");
            return F.Or(F.Regex(i => i.Name, pattern), F.Regex(i => i.Category, pattern),
                F.Regex("tags", pattern), F.Regex(i => i.Description, pattern));
        }));

    /// <summary>Sorts items with a concrete deadline ascending first, placing rolling (null/missing) items last.</summary>
    private async Task<PagedResult<ItemDto>> SearchByDeadlineAsync(
        FilterDefinition<Item> filter, bool hasText, int page, int pageSize, long total, CancellationToken cancellationToken)
    {
        var skip = (page - 1) * pageSize;
        var project = new BsonDocument("doc", "$$ROOT");
        if (hasText) project["score"] = new BsonDocument("$meta", "textScore");

        var addMissingFlag = new BsonDocument("_deadlineMissing", new BsonDocument("$cond", new BsonArray
        {
            new BsonDocument("$eq", new BsonArray
            {
                new BsonDocument("$ifNull", new BsonArray { "$doc.deadline", BsonNull.Value }),
                BsonNull.Value
            }),
            1,
            0
        }));

        var docs = await _db.Items.Aggregate()
            .Match(filter)
            .AppendStage<BsonDocument>(new BsonDocument("$project", project))
            .AppendStage<BsonDocument>(new BsonDocument("$addFields", addMissingFlag))
            .Sort(new BsonDocument { { "_deadlineMissing", 1 }, { "doc.deadline", 1 }, { "doc._id", 1 } })
            .Skip(skip)
            .Limit(pageSize)
            .ToListAsync(cancellationToken);

        var items = docs.Select(d =>
        {
            double? score = hasText ? d["score"].ToDouble() : null;
            return BsonSerializer.Deserialize<Item>(d["doc"].AsBsonDocument).ToDto(score);
        }).ToList();

        return new PagedResult<ItemDto>(items, page, pageSize, total);
    }

    public async Task<ItemDto> GetAsync(string id, string? userId)
    {
        var item = await GetItemAsync(id);
        bool isSaved = false;
        bool isApplied = false;
        bool isCompleted = false;
        int? userRating = null;
        Outcome? userOutcome = null;

        if (userId is not null)
        {
            var user = await _db.Users.Find(u => u.Id == userId).FirstOrDefaultAsync();
            if (user is not null)
            {
                var recorded = await _interactions.RecordViewAsync(user, item);
                if (recorded)
                {
                    item.Stats.Views++;
                }

                var userInteractions = await _db.Interactions
                    .Find(x => x.UserId == userId && x.ItemId == id)
                    .ToListAsync();

                isSaved = userInteractions.Any(x => x.Type == InteractionType.Save);
                isApplied = userInteractions.Any(x => x.Type == InteractionType.Apply);
                var completeInt = userInteractions.FirstOrDefault(x => x.Type == InteractionType.Complete);
                isCompleted = completeInt is not null;
                userOutcome = completeInt?.Outcome;
                userRating = userInteractions.FirstOrDefault(x => x.Type == InteractionType.Rate)?.Rating;
            }
        }
        return item.ToDto(
            isSaved: isSaved,
            isApplied: isApplied,
            isCompleted: isCompleted,
            userRating: userRating,
            userOutcome: userOutcome);
    }

    /// <summary>Funnel, outcomes, rating distribution and monthly views from the interaction log ($facet).</summary>
    public async Task<ItemStatisticsDto> GetStatisticsAsync(string id)
    {
        var item = await GetItemAsync(id);
        var now = DateTime.UtcNow;
        var since = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc).AddMonths(-11);

        var pipeline = new[]
        {
            new BsonDocument("$match", new BsonDocument("itemId", ObjectId.Parse(id))),      // ix_item_type
            new BsonDocument("$facet", new BsonDocument
            {
                { "byType", new BsonArray
                    {
                        new BsonDocument("$group", new BsonDocument
                        {
                            { "_id", "$type" },
                            { "count", new BsonDocument("$sum", 1) },
                            { "users", new BsonDocument("$addToSet", "$userId") }
                        }),
                        new BsonDocument("$project", new BsonDocument { { "count", 1 }, { "uniqueUsers", new BsonDocument("$size", "$users") } })
                    }
                },
                { "outcomes", new BsonArray
                    {
                        new BsonDocument("$match", new BsonDocument("type", nameof(InteractionType.Complete))),
                        new BsonDocument("$group", new BsonDocument { { "_id", "$outcome" }, { "count", new BsonDocument("$sum", 1) } })
                    }
                },
                { "ratings", new BsonArray
                    {
                        new BsonDocument("$match", new BsonDocument("type", nameof(InteractionType.Rate))),
                        new BsonDocument("$group", new BsonDocument { { "_id", "$rating" }, { "count", new BsonDocument("$sum", 1) } })
                    }
                },
                { "monthlyViews", new BsonArray
                    {
                        new BsonDocument("$match", new BsonDocument
                        {
                            { "type", nameof(InteractionType.View) }, { "timestamp", new BsonDocument("$gte", since) }
                        }),
                        new BsonDocument("$group", new BsonDocument
                        {
                            { "_id", new BsonDocument("$dateToString", new BsonDocument { { "format", "%Y-%m" }, { "date", "$timestamp" } }) },
                            { "count", new BsonDocument("$sum", 1) }
                        }),
                        new BsonDocument("$sort", new BsonDocument("_id", 1))
                    }
                }
            })
        };

        var doc = await _db.Interactions.Aggregate<BsonDocument>(pipeline).FirstAsync();

        var byType = doc["byType"].AsBsonArray.Select(x => x.AsBsonDocument).ToDictionary(x => x["_id"].AsString);
        long Count(InteractionType t) => byType.TryGetValue(t.ToString(), out var x) ? x["count"].ToInt64() : 0;
        var uniqueViewers = byType.TryGetValue(nameof(InteractionType.View), out var v) ? v["uniqueUsers"].ToInt64() : 0;
        var successes = doc["outcomes"].AsBsonArray
            .Where(x => x["_id"] == nameof(Outcome.Success)).Select(x => x["count"].ToInt64()).FirstOrDefault();

        var funnel = new FunnelDto(Count(InteractionType.View), uniqueViewers, Count(InteractionType.Save),
            Count(InteractionType.Apply), Count(InteractionType.Complete), successes);
        var conversion = new ConversionDto(
            Percent(funnel.Applications, funnel.UniqueViewers),
            Percent(funnel.Completions, funnel.Applications),
            Percent(funnel.Successes, funnel.Completions));

        var distribution = Enumerable.Range(1, 5).ToDictionary(r => r, _ => 0L);
        foreach (var r in doc["ratings"].AsBsonArray.Where(r => r["_id"].IsNumeric))
            distribution[r["_id"].ToInt32()] = r["count"].ToInt64();
        var ratingCount = distribution.Values.Sum();
        var average = ratingCount == 0 ? 0 : Math.Round(distribution.Sum(kv => kv.Key * kv.Value) / (double)ratingCount, 2);

        var monthly = doc["monthlyViews"].AsBsonArray.Select(x => new MonthlyCountDto(x["_id"].AsString, x["count"].ToInt64())).ToList();

        return new ItemStatisticsDto(item.Id, item.Name, funnel, conversion,
            new RatingSummaryDto(average, ratingCount, distribution), monthly, item.Stats.ToDto());
    }

    // ---------------- write (admin) ----------------

    public async Task<ItemDto> CreateAsync(UpsertItemRequest request)
    {
        Validate(request);
        var item = new Item { CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow };
        request.ApplyTo(item);
        await _db.Items.InsertOneAsync(item);
        return item.ToDto();
    }

    public async Task<ItemDto> UpdateAsync(string id, UpsertItemRequest request)
    {
        Validate(request);
        var item = await GetItemAsync(id);
        request.ApplyTo(item);
        item.UpdatedAt = DateTime.UtcNow;
        await _db.Items.ReplaceOneAsync(i => i.Id == id, item);
        return item.ToDto();
    }

    public async Task DeleteAsync(string id)
    {
        if (!ObjectId.TryParse(id, out _) || (await _db.Items.DeleteOneAsync(i => i.Id == id)).DeletedCount == 0)
            throw AppException.NotFound("Item not found.");
    }

    public async Task RecalculateStatsAsync()
    {
        BsonDocument CountOf(InteractionType t) => new("$sum", new BsonDocument("$cond", new BsonArray
            { new BsonDocument("$eq", new BsonArray { "$type", t.ToString() }), 1, 0 }));

        var group = new BsonDocument("$group", new BsonDocument
        {
            { "_id", "$itemId" },
            { "views", CountOf(InteractionType.View) },
            { "saves", CountOf(InteractionType.Save) },
            { "applications", CountOf(InteractionType.Apply) },
            { "completions", CountOf(InteractionType.Complete) },
            { "successes", new BsonDocument("$sum", new BsonDocument("$cond", new BsonArray
                { new BsonDocument("$eq", new BsonArray { "$outcome", nameof(Outcome.Success) }), 1, 0 })) },
            { "ratingCount", CountOf(InteractionType.Rate) },
            { "ratingSum", new BsonDocument("$sum", new BsonDocument("$ifNull", new BsonArray { "$rating", 0 })) }
        });

        var rows = await _db.Interactions.Aggregate<BsonDocument>(new[] { group }).ToListAsync();
        var writes = rows.Select(r =>
        {
            var count = r["ratingCount"].ToInt64();
            var sum = r["ratingSum"].ToDouble();
            var stats = new ItemStats
            {
                Views = r["views"].ToInt64(), Saves = r["saves"].ToInt64(), Applications = r["applications"].ToInt64(),
                Completions = r["completions"].ToInt64(), Successes = r["successes"].ToInt64(),
                RatingCount = count, RatingSum = sum, AvgRating = count == 0 ? 0 : Math.Round(sum / count, 2)
            };
            return (WriteModel<Item>)new UpdateOneModel<Item>(F.Eq("_id", r["_id"]), Builders<Item>.Update.Set(i => i.Stats, stats));
        }).ToList();

        if (writes.Count > 0) await _db.Items.BulkWriteAsync(writes, new BulkWriteOptions { IsOrdered = false });
    }

    // ---------------- helpers ----------------

    /// <summary>Rules that DataAnnotations cannot express.</summary>
    private static void Validate(UpsertItemRequest r)
    {
        var errors = new Dictionary<string, string[]>();
        void Add(string field, string message) => errors[field] = new[] { message };

        if (!UniversityStructure.IsValidCategory(r.Category))
            Add("category", $"Unknown category. Allowed: {string.Join(", ", UniversityStructure.Categories)}.");
        foreach (var k in r.KpiTargets.Where(k => !KpiKeys.IsValid(k.Kpi)))
            Add("kpiTargets", $"Unknown KPI '{k.Kpi}'. Allowed: {string.Join(", ", KpiKeys.All)}.");

        switch (r.Type)
        {
            case ItemType.Journal when r.Journal is null: Add("journal", "'journal' details are required for type journal."); break;
            case ItemType.Journal when !JournalQuartiles.IsValid(r.Journal.Quartile): Add("journal.quartile", "Quartile must be Q1..Q4."); break;
            case ItemType.Grant when r.Grant is null: Add("grant", "'grant' details are required for type grant."); break;
            case ItemType.Course when r.Course is null: Add("course", "'course' details are required for type course."); break;
            case ItemType.Conference when r.Conference is null: Add("conference", "'conference' details are required for type conference."); break;
        }

        if (errors.Count > 0) throw AppException.BadRequest(errors.First().Value[0], errors);
    }

    private async Task<Item> GetItemAsync(string id)
    {
        if (!ObjectId.TryParse(id, out _)) throw AppException.NotFound("Item not found.");
        return await _db.Items.Find(i => i.Id == id).FirstOrDefaultAsync() ?? throw AppException.NotFound("Item not found.");
    }

    private static SortDefinition<Item> SortBy(ItemSortBy sort) => sort switch
    {
        ItemSortBy.Deadline => Builders<Item>.Sort.Ascending(i => i.Deadline),
        ItemSortBy.Rating => Builders<Item>.Sort.Descending("stats.avgRating").Descending("stats.ratingCount"),
        ItemSortBy.Popularity => Builders<Item>.Sort.Descending("stats.views"),
        _ => Builders<Item>.Sort.Descending(i => i.CreatedAt)
    };

    private static double Percent(long part, long total) => total == 0 ? 0 : Math.Round(100.0 * part / total, 1);
}
