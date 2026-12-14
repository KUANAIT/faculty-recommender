using FacultyRecommender.Application.DTOs;
using FacultyRecommender.Domain;
using FacultyRecommender.Domain.Entities;
using FacultyRecommender.Domain.Enums;
using FacultyRecommender.Infrastructure.Persistence;
using MongoDB.Bson;
using MongoDB.Driver;

namespace FacultyRecommender.Application.Services;

public interface IKpiService
{
    Task<List<KpiNormDto>> GetNormsAsync();
    Task<KpiNormDto> UpdateNormAsync(Position position, UpdateKpiNormRequest request, string changedBy);
    Task<KpiGapDto> GetGapAsync(string userId, int? year);

    /// <summary>Adds KPI gains to the user's record of the year; returns the changes.</summary>
    Task<List<KpiChangeDto>> AddGainsAsync(string userId, int year, List<KpiImpact> gains);
}

public class KpiService : IKpiService
{
    private readonly MongoDbContext _db;

    public KpiService(MongoDbContext db) => _db = db;

    // ---------------- norms ----------------

    public async Task<List<KpiNormDto>> GetNormsAsync() =>
        (await _db.KpiNorms.Find(FilterDefinition<KpiNorm>.Empty).ToListAsync())
        .OrderBy(n => n.Position).Select(n => n.ToDto()).ToList();

    /// <summary>Sets new targets; the previous version is pushed into the embedded History (one atomic update).</summary>
    public async Task<KpiNormDto> UpdateNormAsync(Position position, UpdateKpiNormRequest request, string changedBy)
    {
        var invalid = request.Targets.Keys.Where(k => !KpiKeys.Normed.Contains(k)).ToList();
        if (invalid.Count > 0)
            throw AppException.BadRequest($"Unknown KPI: {string.Join(", ", invalid)}. Allowed: {string.Join(", ", KpiKeys.Normed)}.");
        if (request.Targets.Values.Any(v => v < 0))
            throw AppException.BadRequest("Targets cannot be negative.");

        var current = await GetNormAsync(position);
        var now = DateTime.UtcNow;
        var previous = new NormRevision { Targets = current.Targets, ValidFrom = current.ValidFrom, ValidTo = now, ChangedBy = changedBy };

        var updated = await _db.KpiNorms.FindOneAndUpdateAsync<KpiNorm>(
            n => n.Position == position,
            Builders<KpiNorm>.Update
                .Set(n => n.Targets, request.Targets)
                .Set(n => n.ValidFrom, now)
                .Set(n => n.UpdatedBy, changedBy)
                .Push(n => n.History, previous),
            new FindOneAndUpdateOptions<KpiNorm> { ReturnDocument = ReturnDocument.After });

        return updated.ToDto();
    }

    // ---------------- KPI gap ----------------

    public async Task<KpiGapDto> GetGapAsync(string userId, int? year)
    {
        var user = await _db.Users.Find(u => u.Id == userId).FirstOrDefaultAsync()
                   ?? throw AppException.NotFound("User not found.");
        var norm = await GetNormAsync(user.Profile.Position);
        var y = year ?? DateTime.UtcNow.Year;

        var lines = CalculateGap(user.GetKpiRecord(y), norm);
        var toImprove = lines.Where(l => !l.Met).Select(l => l.Kpi).ToList();
        var overall = lines.Count == 0 ? 100 : Math.Round(lines.Average(l => l.CompletionPercent), 1);
        var hint = toImprove.Count == 0
            ? null
            : $"Find opportunities: GET /api/items/search?kpi={toImprove[0]}&eligibleOnly=true&openOnly=true";

        return new KpiGapDto(user.Id, user.Profile.FullName, user.Profile.Position, y, y == DateTime.UtcNow.Year,
            lines, lines.Count(l => l.Met), lines.Count, overall, toImprove, hint);
    }

    /// <summary>Compares achieved values with the norm. Unmet norms first, the furthest from the target first.</summary>
    public static List<KpiGapLineDto> CalculateGap(KpiRecord? record, KpiNorm norm) =>
        norm.Targets
            .Where(t => t.Value > 0)
            .Select(t =>
            {
                var actual = record?.Get(t.Key) ?? 0;
                var gap = Math.Max(0, t.Value - actual);
                return new KpiGapLineDto(t.Key, KpiKeys.Descriptions.GetValueOrDefault(t.Key, t.Key), t.Value, actual,
                    Math.Round(gap, 2), Math.Round(Math.Min(100, actual / t.Value * 100), 1), gap <= 0);
            })
            .OrderBy(l => l.Met)
            .ThenBy(l => l.CompletionPercent)
            .ToList();

    /// <summary>Null when the user may apply to the item, otherwise the reason.</summary>
    public static string? CheckEligibility(FacultyProfile profile, Eligibility? eligibility)
    {
        if (eligibility is null) return null;
        if (eligibility.MinPosition is { } min && profile.Position < min)
            return $"Requires {min.Title()} or higher (yours: {profile.Position.Title()}).";
        if (eligibility.MinYearsOfExperience is { } years && profile.YearsOfExperience < years)
            return $"Requires at least {years} years of experience (yours: {profile.YearsOfExperience}).";
        return null;
    }

    // ---------------- KPI update after a successful outcome ----------------

    /// <summary>
    /// Step 1: create the year record if it is missing (conditional $push).
    /// Step 2: $inc the values inside that array element (arrayFilters on the year).
    /// </summary>
    public async Task<List<KpiChangeDto>> AddGainsAsync(string userId, int year, List<KpiImpact> gains)
    {
        var filter = Builders<User>.Filter;
        var update = Builders<User>.Update;

        await _db.Users.UpdateOneAsync(
            filter.Eq(u => u.Id, userId) & filter.Not(filter.ElemMatch(u => u.KpiHistory, k => k.Year == year)),
            update.Push(u => u.KpiHistory, new KpiRecord { Year = year }));

        if (gains.Count == 0) return new();

        var before = await _db.Users.FindOneAndUpdateAsync<User>(
            u => u.Id == userId,
            update.Combine(gains.Select(g => update.Inc($"kpiHistory.$[rec].values.{g.Kpi}", g.ExpectedGain))),
            new FindOneAndUpdateOptions<User>
            {
                ReturnDocument = ReturnDocument.Before,
                ArrayFilters = new[] { new BsonDocumentArrayFilterDefinition<BsonDocument>(new BsonDocument("rec.year", year)) }
            });

        var old = before.GetKpiRecord(year)?.Values ?? new Dictionary<string, double>();
        return gains.Select(g => new KpiChangeDto(g.Kpi, old.GetValueOrDefault(g.Kpi), old.GetValueOrDefault(g.Kpi) + g.ExpectedGain)).ToList();
    }

    private async Task<KpiNorm> GetNormAsync(Position position) =>
        await _db.KpiNorms.Find(n => n.Position == position).FirstOrDefaultAsync()
        ?? throw AppException.NotFound($"No KPI norm for position '{position}'.");
}
