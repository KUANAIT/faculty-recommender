using System.Text.RegularExpressions;
using FacultyRecommender.Application.DTOs;
using FacultyRecommender.Domain.Entities;
using FacultyRecommender.Domain.Enums;
using FacultyRecommender.Infrastructure.Persistence;
using Microsoft.Extensions.Caching.Memory;
using MongoDB.Bson;
using MongoDB.Driver;

namespace FacultyRecommender.Application.Services;

public interface IUserAdminService
{
    Task<PagedResult<UserSummaryDto>> ListAsync(UserListQuery query);
    Task<UserSummaryDto> ChangeRoleAsync(string userId, UserRole role, string currentUserId);

    /// <summary>Role stored in the database, or null when the account no longer exists.</summary>
    Task<UserRole?> GetCurrentRoleAsync(string userId);
}

/// <summary>User list and role changes for administrators.</summary>
public class UserAdminService : IUserAdminService
{
    private static readonly FilterDefinitionBuilder<User> F = Builders<User>.Filter;
    private static readonly TimeSpan RoleCacheTime = TimeSpan.FromSeconds(30);

    private readonly MongoDbContext _db;
    private readonly IMemoryCache _cache;

    public UserAdminService(MongoDbContext db, IMemoryCache cache)
    {
        _db = db;
        _cache = cache;
    }

    public async Task<PagedResult<UserSummaryDto>> ListAsync(UserListQuery query)
    {
        var filter = F.Empty;
        if (query.Role is { } role) filter &= F.Eq(u => u.Role, role);
        if (!string.IsNullOrWhiteSpace(query.Q))
        {
            var pattern = new BsonRegularExpression(Regex.Escape(query.Q.Trim()), "i"); // input is text, never a pattern
            filter &= F.Regex(u => u.Email, pattern) | F.Regex(u => u.Profile.FullName, pattern);
        }

        var total = await _db.Users.CountDocumentsAsync(filter);
        var users = await _db.Users.Find(filter)
            .SortBy(u => u.Email)                          // ux_email: unique, so pages never overlap
            .Skip((query.Page - 1) * query.PageSize)
            .Limit(query.PageSize)
            .ToListAsync();

        return new PagedResult<UserSummaryDto>(users.Select(ToSummary).ToList(), query.Page, query.PageSize, total);
    }

    public async Task<UserSummaryDto> ChangeRoleAsync(string userId, UserRole role, string currentUserId)
    {
        // An admin cannot demote themselves, so the system cannot lose its only administrator by mistake.
        if (userId == currentUserId)
            throw AppException.Conflict("You cannot change your own role.");
        if (!ObjectId.TryParse(userId, out _))
            throw AppException.NotFound("User not found.");

        var updated = await _db.Users.FindOneAndUpdateAsync<User>(
            u => u.Id == userId,
            Builders<User>.Update.Set(u => u.Role, role).Set(u => u.UpdatedAt, DateTime.UtcNow),
            new FindOneAndUpdateOptions<User> { ReturnDocument = ReturnDocument.After })
            ?? throw AppException.NotFound("User not found.");

        _cache.Remove(CacheKey(userId)); // tokens issued with the old role stop working on the next request
        return ToSummary(updated);
    }

    public async Task<UserRole?> GetCurrentRoleAsync(string userId)
    {
        if (_cache.TryGetValue(CacheKey(userId), out UserRole cached)) return cached;
        if (!ObjectId.TryParse(userId, out _)) return null;

        var user = await _db.Users.Find(u => u.Id == userId).Project(u => new { u.Role }).FirstOrDefaultAsync();
        if (user is null) return null;

        _cache.Set(CacheKey(userId), user.Role, RoleCacheTime);
        return user.Role;
    }

    private static string CacheKey(string userId) => $"user-role:{userId}";

    private static UserSummaryDto ToSummary(User u) =>
        new(u.Id, u.Email, u.Profile.FullName, u.Profile.Department, u.Role, u.LastLoginAt);
}
