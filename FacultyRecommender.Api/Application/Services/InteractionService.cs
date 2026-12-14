using FacultyRecommender.Application.DTOs;
using FacultyRecommender.Domain.Entities;
using FacultyRecommender.Domain.Enums;
using FacultyRecommender.Infrastructure.Persistence;
using MongoDB.Bson;
using MongoDB.Driver;

namespace FacultyRecommender.Application.Services;

public interface IInteractionService
{
    /// <summary>Records an interaction and enforces the life-cycle rules.</summary>
    Task<InteractionResultDto> RecordAsync(string userId, RecordInteractionRequest request);

    /// <summary>Records a view (used when a logged-in user opens an item).</summary>
    Task<bool> RecordViewAsync(User user, Item item);
}

/// <summary>
/// Life cycle: view → save → apply → complete(success | fail), plus rate.
///   apply    – once per item, before the deadline, only if eligible;
///   complete – only after apply, once; success adds the item's KPI gains to the user's KPI record;
///   rate     – 1..5, only for items the user interacted with; a repeated rating replaces the old one;
///   save     – idempotent.
/// Every accepted event atomically updates the item's denormalized counters.
/// </summary>
public class InteractionService : IInteractionService
{
    private readonly MongoDbContext _db;
    private readonly IKpiService _kpi;
    private readonly IRecommendationService _recs;

    public InteractionService(MongoDbContext db, IKpiService kpi, IRecommendationService recs)
    {
        _db = db;
        _kpi = kpi;
        _recs = recs;
    }

    public async Task<InteractionResultDto> RecordAsync(string userId, RecordInteractionRequest request)
    {
        var user = await _db.Users.Find(u => u.Id == userId).FirstOrDefaultAsync()
                   ?? throw AppException.NotFound("User not found.");
        var item = ObjectId.TryParse(request.ItemId, out _)
            ? await _db.Items.Find(i => i.Id == request.ItemId).FirstOrDefaultAsync()
            : null;
        if (item is null) throw AppException.NotFound("Item not found.");

        var res = request.Type!.Value switch
        {
            InteractionType.View => await ViewAsync(user, item),
            InteractionType.Save => await SaveAsync(user, item, request.Note),
            InteractionType.Apply => await ApplyAsync(user, item, request.Note),
            InteractionType.Complete => await CompleteAsync(user, item, request.Outcome, request.Note),
            InteractionType.Rate => await RateAsync(user, item, request.Rating, request.Note),
            _ => throw AppException.BadRequest("Unsupported interaction type.")
        };

        _recs.InvalidateUserCache(userId);
        return res;
    }

    public async Task<bool> RecordViewAsync(User user, Item item)
    {
        var res = await ViewAsync(user, item);
        _recs.InvalidateUserCache(user.Id);
        return res.Message == "View recorded.";
    }

    private async Task<InteractionResultDto> ViewAsync(User user, Item item)
    {
        var cutoff = DateTime.UtcNow.AddMinutes(-15);
        var recent = await _db.Interactions
            .Find(x => x.UserId == user.Id && x.ItemId == item.Id && x.Type == InteractionType.View && x.Timestamp >= cutoff)
            .SortByDescending(x => x.Timestamp)
            .FirstOrDefaultAsync();

        if (recent is not null)
        {
            return new InteractionResultDto(recent.ToDto(), "Recent view acknowledged.");
        }

        var view = Interaction.Create(user, item, InteractionType.View, DateTime.UtcNow);
        await _db.Interactions.InsertOneAsync(view);
        await IncrementAsync(item.Id, "stats.views");
        return new InteractionResultDto(view.ToDto(), "View recorded.");
    }

    private async Task<InteractionResultDto> SaveAsync(User user, Item item, string? note)
    {
        var existing = await FindAsync(user.Id, item.Id, InteractionType.Save);
        if (existing is not null) return new InteractionResultDto(existing.ToDto(), "Item was already saved.");

        var save = Interaction.Create(user, item, InteractionType.Save, DateTime.UtcNow, note: note);
        await InsertOnceAsync(save);
        await IncrementAsync(item.Id, "stats.saves");
        return new InteractionResultDto(save.ToDto(), "Item saved.");
    }

    private async Task<InteractionResultDto> ApplyAsync(User user, Item item, string? note)
    {
        var now = DateTime.UtcNow;
        if (await FindAsync(user.Id, item.Id, InteractionType.Apply) is not null)
            throw AppException.Conflict("You have already applied / submitted to this item.");
        if (!item.IsOpenAt(now))
            throw AppException.BadRequest($"The deadline has passed ({item.Deadline:yyyy-MM-dd}).");
        if (KpiService.CheckEligibility(user.Profile, item.Eligibility) is { } reason)
            throw AppException.Forbidden("Not eligible: " + reason);

        var apply = Interaction.Create(user, item, InteractionType.Apply, now, note: note);
        await InsertOnceAsync(apply);
        await IncrementAsync(item.Id, "stats.applications");

        var message = item.Type switch
        {
            ItemType.Journal => "Manuscript submission recorded.",
            ItemType.Grant => "Grant application recorded.",
            ItemType.Course => "Course enrolment recorded.",
            _ => "Conference registration recorded."
        };
        return new InteractionResultDto(apply.ToDto(), message);
    }

    private async Task<InteractionResultDto> CompleteAsync(User user, Item item, Outcome? outcome, string? note)
    {
        if (outcome is null)
            throw AppException.BadRequest("Outcome is required for 'complete': success or fail.");
        if (await FindAsync(user.Id, item.Id, InteractionType.Apply) is null)
            throw AppException.BadRequest("You must apply / submit before completing.");
        if (await FindAsync(user.Id, item.Id, InteractionType.Complete) is not null)
            throw AppException.Conflict("This item has already been completed.");

        var complete = Interaction.Create(user, item, InteractionType.Complete, DateTime.UtcNow, outcome: outcome, note: note);
        await InsertOnceAsync(complete);

        if (outcome == Outcome.Fail)
        {
            await IncrementAsync(item.Id, "stats.completions");
            return new InteractionResultDto(complete.ToDto(), "Outcome recorded (fail). KPIs unchanged.");
        }

        await IncrementAsync(item.Id, "stats.completions", "stats.successes");
        var year = complete.Timestamp.Year;
        var changes = await _kpi.AddGainsAsync(user.Id, year, item.KpiTargets);
        return new InteractionResultDto(complete.ToDto(), $"Outcome recorded (success). KPI record for {year} updated.", changes);
    }

    private async Task<InteractionResultDto> RateAsync(User user, Item item, int? rating, string? note)
    {
        if (rating is null)
            throw AppException.BadRequest("Rating is required for 'rate': an integer from 1 to 5.");

        var touched = await _db.Interactions
            .Find(x => x.UserId == user.Id && x.ItemId == item.Id).AnyAsync();      // ix_user_item
        if (!touched)
            throw AppException.BadRequest("You can only rate items you have viewed or used.");

        var existing = await FindAsync(user.Id, item.Id, InteractionType.Rate);
        if (existing is null)
        {
            var rate = Interaction.Create(user, item, InteractionType.Rate, DateTime.UtcNow, rating: rating, note: note);
            await InsertOnceAsync(rate);
            await UpdateRatingAsync(item.Id, rating.Value, 1);
            return new InteractionResultDto(rate.ToDto(), "Rating saved.");
        }

        var delta = rating.Value - (existing.Rating ?? 0);
        existing.Rating = rating;
        existing.Note = note ?? existing.Note;
        existing.Timestamp = DateTime.UtcNow;
        await _db.Interactions.ReplaceOneAsync(x => x.Id == existing.Id, existing);
        await UpdateRatingAsync(item.Id, delta, 0);
        return new InteractionResultDto(existing.ToDto(), "Rating updated.");
    }

    // ---------------- helpers ----------------

    private async Task<Interaction?> FindAsync(string userId, string itemId, InteractionType type) =>
        await _db.Interactions
            .Find(x => x.UserId == userId && x.ItemId == itemId && x.Type == type)   // ux_user_item_type_once
            .FirstOrDefaultAsync();

    /// <summary>Insert for once-per-item events; the partial unique index catches concurrent duplicates.</summary>
    private async Task InsertOnceAsync(Interaction interaction)
    {
        try
        {
            await _db.Interactions.InsertOneAsync(interaction);
        }
        catch (MongoWriteException ex) when (ex.WriteError?.Category == ServerErrorCategory.DuplicateKey)
        {
            throw AppException.Conflict($"'{interaction.Type}' was already recorded for this item.");
        }
    }

    private Task IncrementAsync(string itemId, params string[] fields) =>
        _db.Items.UpdateOneAsync(i => i.Id == itemId,
            Builders<Item>.Update.Combine(fields.Select(f => Builders<Item>.Update.Inc(f, 1L))));

    /// <summary>One atomic pipeline update: change sum and count, then recompute the average from them.</summary>
    private Task UpdateRatingAsync(string itemId, double sumDelta, long countDelta)
    {
        var pipeline = PipelineDefinition<Item, Item>.Create(new[]
        {
            new BsonDocument("$set", new BsonDocument
            {
                { "stats.ratingSum", new BsonDocument("$add", new BsonArray { "$stats.ratingSum", sumDelta }) },
                { "stats.ratingCount", new BsonDocument("$add", new BsonArray { "$stats.ratingCount", countDelta }) }
            }),
            new BsonDocument("$set", new BsonDocument("stats.avgRating", new BsonDocument("$cond", new BsonArray
            {
                new BsonDocument("$gt", new BsonArray { "$stats.ratingCount", 0 }),
                new BsonDocument("$round", new BsonArray
                {
                    new BsonDocument("$divide", new BsonArray { "$stats.ratingSum", "$stats.ratingCount" }), 2
                }),
                0
            })))
        });
        return _db.Items.UpdateOneAsync(i => i.Id == itemId, Builders<Item>.Update.Pipeline(pipeline));
    }
}
