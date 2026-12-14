using FacultyRecommender.Application.DTOs;
using FacultyRecommender.Domain;
using FacultyRecommender.Domain.Entities;
using FacultyRecommender.Domain.Enums;
using FacultyRecommender.Infrastructure.Persistence;
using MongoDB.Bson;
using MongoDB.Bson.Serialization;
using MongoDB.Driver;

namespace FacultyRecommender.Application.Services;

public interface IUserService
{
    Task<UserDto> GetProfileAsync(string userId);
    Task<UserDto> UpdateProfileAsync(string userId, UpdateProfileRequest request);
    Task<PagedResult<HistoryEntryDto>> GetHistoryAsync(string userId, InteractionType? type, int page, int pageSize);
}

public class UserService : IUserService
{
    private readonly MongoDbContext _db;

    public UserService(MongoDbContext db) => _db = db;

    public async Task<UserDto> GetProfileAsync(string userId) => (await GetUserAsync(userId)).ToDto();

    public async Task<UserDto> UpdateProfileAsync(string userId, UpdateProfileRequest request)
    {
        if (request.FullName is null && request.Department is null && request.Position is null &&
            request.YearsOfExperience is null && request.TeachingLoadHours is null && request.ResearchAreas is null)
            throw AppException.BadRequest("Nothing to update: provide at least one field.");

        var user = await GetUserAsync(userId);
        var profile = user.Profile;

        if (request.FullName is not null) profile.FullName = request.FullName.Trim();
        if (request.Department is not null)
        {
            var department = UniversityStructure.FindDepartment(request.Department)
                ?? throw AppException.BadRequest(
                    $"Unknown department. Allowed: {string.Join(", ", UniversityStructure.Departments.Select(d => d.Name))}.");
            profile.Department = department.Name;
            profile.School = department.School;
        }
        if (request.Position is not null) profile.Position = request.Position.Value;
        if (request.YearsOfExperience is not null) profile.YearsOfExperience = request.YearsOfExperience.Value;
        if (request.TeachingLoadHours is not null) profile.TeachingLoadHours = request.TeachingLoadHours.Value;
        if (request.ResearchAreas is not null) profile.ResearchAreas = request.ResearchAreas.Select(a => a.Trim()).ToList();

        var updated = await _db.Users.FindOneAndUpdateAsync<User>(
            u => u.Id == userId,
            Builders<User>.Update.Set(u => u.Profile, profile).Set(u => u.UpdatedAt, DateTime.UtcNow),
            new FindOneAndUpdateOptions<User> { ReturnDocument = ReturnDocument.After });
        return updated.ToDto();
    }

    /// <summary>History newest first: $match → $sort → $skip/$limit → $lookup items (name, type, category).</summary>
    public async Task<PagedResult<HistoryEntryDto>> GetHistoryAsync(string userId, InteractionType? type, int page, int pageSize)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var filter = Builders<Interaction>.Filter.Eq(x => x.UserId, userId);
        if (type is not null) filter &= Builders<Interaction>.Filter.Eq(x => x.Type, type.Value);

        var total = await _db.Interactions.CountDocumentsAsync(filter);

        var lookup = new BsonDocument("$lookup", new BsonDocument
        {
            { "from", MongoDbContext.ItemsCollection },
            { "localField", "itemId" },
            { "foreignField", "_id" },
            { "pipeline", new BsonArray { new BsonDocument("$project", new BsonDocument { { "name", 1 }, { "type", 1 }, { "category", 1 } }) } },
            { "as", "item" }
        });

        var rows = await _db.Interactions.Aggregate()
            .Match(filter)                                  // ix_user_timestamp
            .SortByDescending(x => x.Timestamp)
            .Skip((page - 1) * pageSize)
            .Limit(pageSize)
            .AppendStage<BsonDocument>(lookup)
            .ToListAsync();

        var entries = rows.Select(r =>
        {
            var x = BsonSerializer.Deserialize<Interaction>(r);
            var item = r["item"].AsBsonArray.FirstOrDefault()?.AsBsonDocument;
            return new HistoryEntryDto(x.Id, x.Type, x.Timestamp, x.Rating, x.Outcome, x.Note, x.ItemId,
                item?["name"].AsString ?? "[deleted item]",
                item is null ? x.ItemType : Enum.Parse<ItemType>(item["type"].AsString),
                item?["category"].AsString ?? x.Category);
        }).ToList();

        return new PagedResult<HistoryEntryDto>(entries, page, pageSize, total);
    }

    private async Task<User> GetUserAsync(string userId) =>
        await _db.Users.Find(u => u.Id == userId).FirstOrDefaultAsync()
        ?? throw AppException.NotFound("User not found.");
}
