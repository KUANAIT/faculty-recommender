using FacultyRecommender.Domain;
using FacultyRecommender.Domain.Entities;
using FacultyRecommender.Domain.Enums;
using FacultyRecommender.Infrastructure.Persistence;
using FacultyRecommender.Infrastructure.Security;
using Microsoft.Extensions.Options;
using MongoDB.Driver;

namespace FacultyRecommender.Application.Services;

public class SeedSettings
{
    /// <summary>Generate demo data on startup when the items collection is empty.</summary>
    public bool OnStartup { get; set; } = true;
    public string AdminEmail { get; set; } = "admin@university.edu";
    public string AdminPassword { get; set; } = "Admin12345!";
    public string ManagerEmail { get; set; } = "manager@university.edu";
    public string ManagerPassword { get; set; } = "Manager12345!";
}

/// <summary>Startup: indexes → KPI norms, admin and manager (always) → demo data (optional).</summary>
public class DatabaseSeeder
{
    private readonly MongoDbContext _db;
    private readonly IPasswordHasher _hasher;
    private readonly IItemService _items;
    private readonly SeedSettings _settings;
    private readonly ILogger<DatabaseSeeder> _logger;

    public DatabaseSeeder(MongoDbContext db, IPasswordHasher hasher, IItemService items,
        IOptions<SeedSettings> settings, ILogger<DatabaseSeeder> logger)
    {
        _db = db;
        _hasher = hasher;
        _items = items;
        _settings = settings.Value;
        _logger = logger;
    }

    /// <param name="forceDemoData">Generate demo data (if the catalog is empty) even when Seed:OnStartup is false.</param>
    /// <param name="scale">Scale multiplier (1, 2, 4, 8) for demo data generation.</param>
    public async Task InitializeAsync(bool forceDemoData = false, int scale = 1)
    {
        await _db.EnsureIndexesAsync();
        await SeedNormsAsync();
        await SeedAdminAsync();
        await SeedManagerAsync();

        if (!forceDemoData && !_settings.OnStartup) return;
        if (await _db.Items.CountDocumentsAsync(FilterDefinition<Item>.Empty) > 0)
        {
            _logger.LogInformation("Demo data already present – seeding skipped");
            return;
        }
        await SeedDemoDataAsync(scale);
    }

    /// <summary>Drops all collections and generates everything again ("dotnet run -- seed --reset").</summary>
    public async Task ResetAsync(int scale = 1)
    {
        _logger.LogWarning("Dropping collections ...");
        foreach (var name in MongoDbContext.AllCollections)
            await _db.Database.DropCollectionAsync(name);

        await _db.EnsureIndexesAsync();
        await SeedNormsAsync();
        await SeedAdminAsync();
        await SeedManagerAsync();
        await SeedDemoDataAsync(scale);
    }

    private async Task SeedNormsAsync()
    {
        if (await _db.KpiNorms.CountDocumentsAsync(FilterDefinition<KpiNorm>.Empty) > 0) return;

        // includes one past policy change (Sept 2024): Q1/Q2 requirement for associate professors, higher for professors
        var initial = new DateTime(2020, 9, 1, 0, 0, 0, DateTimeKind.Utc);
        var policyChange = new DateTime(2024, 9, 1, 0, 0, 0, DateTimeKind.Utc);

        await _db.KpiNorms.InsertManyAsync(new[]
        {
            Norm(Position.Assistant, Targets(1, 0, 0, 1, 72), initial),
            Norm(Position.SeniorLecturer, Targets(2, 0, 0, 1, 72), initial),
            Norm(Position.AssociateProfessor, Targets(3, 1, 1, 1, 72), policyChange, "academic council",
                new NormRevision { Targets = Targets(3, 0, 1, 1, 72), ValidFrom = initial, ValidTo = policyChange, ChangedBy = "system" }),
            Norm(Position.Professor, Targets(4, 2, 1, 2, 72), policyChange, "academic council",
                new NormRevision { Targets = Targets(4, 1, 1, 2, 72), ValidFrom = initial, ValidTo = policyChange, ChangedBy = "system" })
        });
        _logger.LogInformation("KPI norms created");

        static KpiNorm Norm(Position p, Dictionary<string, double> targets, DateTime validFrom,
            string updatedBy = "system", params NormRevision[] history) => new()
        {
            Position = p, Title = p.Title(), Targets = targets, ValidFrom = validFrom, UpdatedBy = updatedBy, History = history.ToList()
        };

        static Dictionary<string, double> Targets(double publications, double q1q2, double grants, double conferences, double pdHours) => new()
        {
            [KpiKeys.Publications] = publications,
            [KpiKeys.Q1Q2Publications] = q1q2,
            [KpiKeys.Grants] = grants,
            [KpiKeys.Conferences] = conferences,
            [KpiKeys.PdHours] = pdHours
        };
    }

    private Task SeedAdminAsync() =>
        SeedStaffAsync(_settings.AdminEmail, _settings.AdminPassword, UserRole.Admin,
            new FacultyProfile { FullName = "System Administrator", Position = Position.Professor });

    private Task SeedManagerAsync()
    {
        var department = UniversityStructure.Departments[0];
        return SeedStaffAsync(_settings.ManagerEmail, _settings.ManagerPassword, UserRole.Manager,
            new FacultyProfile
            {
                FullName = "Department Manager",
                School = department.School,
                Department = department.Name,
                Position = Position.AssociateProfessor
            });
    }

    private async Task SeedStaffAsync(string rawEmail, string password, UserRole role, FacultyProfile profile)
    {
        var email = rawEmail.Trim().ToLowerInvariant();
        if (await _db.Users.Find(u => u.Email == email).AnyAsync()) return;

        await _db.Users.InsertOneAsync(new User
        {
            Email = email,
            PasswordHash = _hasher.Hash(password),
            Role = role,
            Profile = profile
        });
        _logger.LogInformation("{Role} user {Email} created", role, email);
    }

    private async Task SeedDemoDataAsync(int scale = 1)
    {
        var norms = (await _db.KpiNorms.Find(FilterDefinition<KpiNorm>.Empty).ToListAsync()).ToDictionary(n => n.Position);
        var data = new DemoDataGenerator(_hasher, DateTime.UtcNow, scale).Generate(norms);

        await _db.Users.InsertManyAsync(data.Users);
        await _db.Items.InsertManyAsync(data.Items);
        foreach (var batch in data.Interactions.Chunk(5000))
            await _db.Interactions.InsertManyAsync(batch, new InsertManyOptions { IsOrdered = false });
        await _items.RecalculateStatsAsync();

        _logger.LogInformation(
            "Seed complete (scale {Scale}): {Users} faculty, {Items} items, {Interactions} interactions. Demo login: {Email} / {Password}",
            scale, data.Users.Count, data.Items.Count, data.Interactions.Count, DemoDataGenerator.DemoEmail, DemoDataGenerator.DemoPassword);
    }
}
