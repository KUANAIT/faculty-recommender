using FacultyRecommender.Application.DTOs;
using FacultyRecommender.Domain;
using FacultyRecommender.Domain.Entities;
using FacultyRecommender.Domain.Enums;
using FacultyRecommender.Infrastructure.Persistence;
using FacultyRecommender.Infrastructure.Security;
using MongoDB.Driver;

namespace FacultyRecommender.Application.Services;

public interface IAuthService
{
    Task<AuthResponse> RegisterAsync(RegisterRequest request);
    Task<AuthResponse> LoginAsync(LoginRequest request);
}

public class AuthService : IAuthService
{
    private readonly MongoDbContext _db;
    private readonly IPasswordHasher _hasher;
    private readonly ITokenService _tokenService;

    public AuthService(MongoDbContext db, IPasswordHasher hasher, ITokenService tokenService)
    {
        _db = db;
        _hasher = hasher;
        _tokenService = tokenService;
    }

    public async Task<AuthResponse> RegisterAsync(RegisterRequest request)
    {
        var department = UniversityStructure.FindDepartment(request.Department)
            ?? throw AppException.BadRequest(
                $"Unknown department. Allowed: {string.Join(", ", UniversityStructure.Departments.Select(d => d.Name))}.");

        var email = request.Email.Trim().ToLowerInvariant();
        if (await _db.Users.Find(u => u.Email == email).AnyAsync())
            throw AppException.Conflict("A user with this e-mail is already registered.");

        var user = new User
        {
            Email = email,
            PasswordHash = _hasher.Hash(request.Password),
            Role = UserRole.Faculty,
            Profile = new FacultyProfile
            {
                FullName = request.FullName.Trim(),
                School = department.School,
                Department = department.Name,
                Position = request.Position!.Value,
                YearsOfExperience = request.YearsOfExperience,
                TeachingLoadHours = request.TeachingLoadHours,
                ResearchAreas = request.ResearchAreas?.Select(a => a.Trim()).Where(a => a.Length > 0).ToList() ?? new()
            },
            KpiHistory = new() { new KpiRecord { Year = DateTime.UtcNow.Year } },
            LastLoginAt = DateTime.UtcNow
        };

        try
        {
            await _db.Users.InsertOneAsync(user); // unique index ux_email protects against concurrent duplicates
        }
        catch (MongoWriteException ex) when (ex.WriteError?.Category == ServerErrorCategory.DuplicateKey)
        {
            throw AppException.Conflict("A user with this e-mail is already registered.");
        }

        return CreateResponse(user);
    }

    public async Task<AuthResponse> LoginAsync(LoginRequest request)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        var user = await _db.Users.Find(u => u.Email == email).FirstOrDefaultAsync();
        if (user is null || !_hasher.Verify(request.Password, user.PasswordHash))
            throw AppException.Unauthorized("Invalid e-mail or password.");

        user.LastLoginAt = DateTime.UtcNow;
        await _db.Users.UpdateOneAsync(u => u.Id == user.Id, Builders<User>.Update.Set(u => u.LastLoginAt, user.LastLoginAt));
        return CreateResponse(user);
    }

    private AuthResponse CreateResponse(User user)
    {
        var (token, expiresAt) = _tokenService.GenerateToken(user);
        return new AuthResponse(token, expiresAt, user.ToDto());
    }
}
