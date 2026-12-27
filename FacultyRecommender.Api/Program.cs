using System.Diagnostics;
using System.Reflection;
using System.Text.Json;
using System.Text.Json.Serialization;
using FacultyRecommender.Api.Middleware;
using FacultyRecommender.Application.DTOs;
using FacultyRecommender.Application.Services;
using FacultyRecommender.Domain.Entities;
using FacultyRecommender.Domain.Enums;
using FacultyRecommender.Infrastructure.Persistence;
using FacultyRecommender.Infrastructure.Security;
using FacultyRecommender.Infrastructure.Swagger;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Mvc;
using Microsoft.OpenApi.Models;
using MongoDB.Driver;

// .env is searched in the current folder and its parents; real environment variables win
DotNetEnv.Env.NoClobber().TraversePath().Load();

var builder = WebApplication.CreateBuilder(args);

// ---------- settings (.env: MongoDB__ConnectionString, Jwt__Secret, Seed__AdminPassword, ...) ----------
builder.Services.Configure<MongoDbSettings>(builder.Configuration.GetSection("MongoDB"));
builder.Services.Configure<JwtSettings>(builder.Configuration.GetSection("Jwt"));
builder.Services.Configure<SeedSettings>(builder.Configuration.GetSection("Seed"));

var mongoSettings = builder.Configuration.GetSection("MongoDB").Get<MongoDbSettings>() ?? new MongoDbSettings();
var jwtSettings = builder.Configuration.GetSection("Jwt").Get<JwtSettings>() ?? new JwtSettings();

if (string.IsNullOrWhiteSpace(mongoSettings.ConnectionString))
    throw new InvalidOperationException("MongoDB connection string is required. Set MongoDB__ConnectionString in .env.");
if (jwtSettings.Secret.Length < JwtSettings.MinSecretLength)
    throw new InvalidOperationException($"JWT secret must be at least {JwtSettings.MinSecretLength} characters. Set Jwt__Secret in .env.");

// ---------- services ----------
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        policy.AllowAnyOrigin()
              .AllowAnyHeader()
              .AllowAnyMethod();
    });
});
builder.Services.AddMemoryCache();
builder.Services.AddSingleton<MongoDbContext>();
builder.Services.AddSingleton<IPasswordHasher, BcryptPasswordHasher>();
builder.Services.AddSingleton<ITokenService, TokenService>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IUserService, UserService>();
builder.Services.AddScoped<IUserAdminService, UserAdminService>();
builder.Services.AddScoped<IKpiService, KpiService>();
builder.Services.AddScoped<IItemService, ItemService>();
builder.Services.AddScoped<IRecommendationService, RecommendationService>();
builder.Services.AddScoped<IInteractionService, InteractionService>();
builder.Services.AddScoped<IAnalyticsService, AnalyticsService>();
builder.Services.AddScoped<DatabaseSeeder>();
builder.Services.AddHostedService<ItemSimilarityBackgroundService>();

builder.Services.AddControllers()
    .AddJsonOptions(o =>
    {
        o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase));
        o.JsonSerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull;
    })
    .ConfigureApiBehaviorOptions(o =>
    {
        // DataAnnotations errors in the same ApiError format as business errors
        o.InvalidModelStateResponseFactory = context =>
        {
            var errors = context.ModelState
                .Where(e => e.Value!.Errors.Count > 0)
                .ToDictionary(
                    e => e.Key,
                    e => e.Value!.Errors.Select(x => string.IsNullOrEmpty(x.ErrorMessage) ? "Invalid value." : x.ErrorMessage).ToArray());
            return new BadRequestObjectResult(new ApiError("Validation failed.", errors));
        };
    });

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(o =>
    {
        o.TokenValidationParameters = TokenService.CreateValidationParameters(jwtSettings);
        o.Events = new JwtBearerEvents { OnTokenValidated = CurrentRoleValidation.ValidateAsync };
    });
builder.Services.AddAuthorization();

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "Faculty Development Recommender API",
        Version = "v1",
        Description = "MongoDB backend: faculty profiles with KPI history, catalog of development opportunities " +
                      "(journals, grants, courses, conferences), interactions, search, KPI norms and analytics."
    });
    var scheme = new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Paste the token from /api/auth/login",
        Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" }
    };
    c.AddSecurityDefinition("Bearer", scheme);
    c.AddSecurityRequirement(new OpenApiSecurityRequirement { { scheme, Array.Empty<string>() } });
    c.OperationFilter<AuthorizeOperationFilter>();

    var xml = Path.Combine(AppContext.BaseDirectory, $"{Assembly.GetExecutingAssembly().GetName().Name}.xml");
    if (File.Exists(xml)) c.IncludeXmlComments(xml);
});

var app = builder.Build();

// ---------- database: indexes, KPI norms, admin, demo data ----------
// "dotnet run -- seed" generates demo data if the catalog is empty, "seed --reset" regenerates everything; both exit afterwards
using (var scope = app.Services.CreateScope())
{
    var seeder = scope.ServiceProvider.GetRequiredService<DatabaseSeeder>();
    try
    {
        int scale = 1;
        var scaleIdx = Array.IndexOf(args, "--scale");
        if (scaleIdx >= 0 && scaleIdx < args.Length - 1 && int.TryParse(args[scaleIdx + 1], out var parsedScale))
        {
            scale = Math.Max(1, parsedScale);
        }

        if (args.Contains("seed"))
        {
            if (args.Contains("--reset")) await seeder.ResetAsync(scale);
            else await seeder.InitializeAsync(forceDemoData: true, scale: scale);
            return;
        }

        if (args.Contains("perf"))
        {
            await RunPerfBenchmarkAsync(scope.ServiceProvider, args);
            return;
        }

        await seeder.InitializeAsync();
    }
    catch (TimeoutException ex)
    {
        app.Logger.LogCritical(ex, "MongoDB is not reachable. Check MongoDB__ConnectionString and Network Access (IP list) in Atlas.");
        return;
    }
}

// ---------- pipeline ----------
app.UseMiddleware<ExceptionHandlingMiddleware>();
app.UseCors();
app.UseSwagger();
app.UseSwaggerUI(c => c.DocumentTitle = "Faculty Development Recommender API");
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.MapGet("/", () => Results.Redirect("/swagger")).ExcludeFromDescription();

app.Run();

static async Task RunPerfBenchmarkAsync(IServiceProvider sp, string[] args)
{
    var db = sp.GetRequiredService<MongoDbContext>();
    var recService = sp.GetRequiredService<IRecommendationService>();
    var inv = System.Globalization.CultureInfo.InvariantCulture;

    int ArgInt(string name, int def)
    {
        var i = Array.IndexOf(args, name);
        return i >= 0 && i < args.Length - 1 && int.TryParse(args[i + 1], out var v) ? Math.Max(1, v) : def;
    }
    int sampleSize = ArgInt("--users", 200);       // users measured in precomputed / cache modes
    int naiveSize = ArgInt("--naive-users", 50);    // naive mode is slow on large data -> smaller sample
    const int warmup = 5;                           // unmeasured calls per mode (JIT, connection pool, norm cache)

    long userCount = await db.Users.CountDocumentsAsync(FilterDefinition<User>.Empty);
    long itemCount = await db.Items.CountDocumentsAsync(FilterDefinition<Item>.Empty);
    long interactionCount = await db.Interactions.CountDocumentsAsync(FilterDefinition<Interaction>.Empty);
    int scale = Math.Max(1, (int)Math.Round(userCount / 300.0));

    Console.WriteLine();
    Console.WriteLine("================================================================================");
    Console.WriteLine($" PERFORMANCE BENCHMARK ({userCount} users, {itemCount} items, {interactionCount} interactions, scale ~{scale})");
    Console.WriteLine("================================================================================");

    Console.Write("1. Rebuilding item similarities... ");
    var rebuildResult = await recService.RebuildSimilaritiesAsync();
    long rebuildMs = rebuildResult.DurationMs;
    Console.WriteLine($"done ({rebuildMs} ms, {rebuildResult.Items} items, {rebuildResult.Pairs} pairs).");

    var facultyIds = await db.Users.Find(u => u.Role == UserRole.Faculty).Project(u => u.Id).ToListAsync();
    var rng = new Random(42);
    var shuffled = facultyIds.OrderBy(_ => rng.Next()).ToList();
    var sample = shuffled.Take(sampleSize).ToList();
    var naiveSample = shuffled.Take(Math.Min(naiveSize, sample.Count)).ToList();
    var warmupUsers = shuffled.Skip(sample.Count).Take(warmup).DefaultIfEmpty(shuffled[0]).ToList();

    async Task<(List<double> Times, double Queries)> Measure(string label, List<string> users, string mode)
    {
        Console.Write($"   - {label,-18} ({users.Count} users)... ");
        var times = new List<double>(users.Count);
        long before = MongoDbContext.CommandCount;
        foreach (var id in users)
        {
            var sw = Stopwatch.StartNew();
            await recService.GetRecommendationsAsync(id, limit: 10, mode: mode);
            times.Add(sw.Elapsed.TotalMilliseconds);
        }
        double queries = (double)(MongoDbContext.CommandCount - before) / users.Count;
        Console.WriteLine($"done (mean {times.Average():F1} ms, {queries:F1} DB queries/request).");
        return (times, queries);
    }

    Console.WriteLine("2. Warm-up (not measured)...");
    foreach (var id in warmupUsers)
    {
        await recService.GetRecommendationsAsync(id, limit: 10, mode: "naive");
        await recService.GetRecommendationsAsync(id, limit: 10, mode: "precomputed");
    }

    Console.WriteLine("3. Measuring...");
    var naive = await Measure("naive", naiveSample, "naive");
    recService.InvalidateAll();                                  // cold cache for the precomputed run
    var pre = await Measure("precomputed", sample, "precomputed");
    var cache = await Measure("precomputed+cache", sample, "precomputed");   // same users again -> served from cache

    static (double P50, double P95, double P99, double Mean) Stats(List<double> t)
    {
        var s = t.OrderBy(x => x).ToList();
        double P(double q) => s[(int)Math.Clamp(Math.Ceiling(q * s.Count) - 1, 0, s.Count - 1)];
        return (Math.Round(P(0.50), 2), Math.Round(P(0.95), 2), Math.Round(P(0.99), 2), Math.Round(t.Average(), 2));
    }

    Console.Write("4. Offline evaluation (k = 10)... ");
    var eval = await recService.EvaluateAsync(10);
    Console.WriteLine($"done ({eval.UsersEvaluated} users, {eval.DurationMs} ms).");

    // ---------- save results ----------
    var dir = new DirectoryInfo(Directory.GetCurrentDirectory());
    while (dir != null && !File.Exists(Path.Combine(dir.FullName, "FacultyRecommender.sln"))) dir = dir.Parent;
    var perfDir = Path.Combine(dir?.FullName ?? Directory.GetCurrentDirectory(), "docs", "perf");
    Directory.CreateDirectory(perfDir);

    const string header = "timestamp,scale,users,items,interactions,mode,sampleUsers,p50,p95,p99,mean,dbQueriesPerRequest,rebuildMs,pairs";
    var csvPath = Path.Combine(perfDir, "results.csv");
    if (File.Exists(csvPath) && File.ReadLines(csvPath).FirstOrDefault(l => l.Trim().Length > 0) != header)
    {
        // results of the previous version (other columns) are kept for the before/after comparison
        File.Move(csvPath, Path.Combine(perfDir, $"results_v1_{DateTime.Now:yyyyMMddHHmmss}.csv"));
    }
    if (!File.Exists(csvPath)) await File.WriteAllTextAsync(csvPath, header + "\n");

    var ts = DateTime.UtcNow.ToString("s", inv);
    var rows = new (string Mode, List<double> Times, double Queries)[]
        { ("naive", naive.Times, naive.Queries), ("precomputed", pre.Times, pre.Queries), ("precomputed+cache", cache.Times, cache.Queries) };
    var lines = rows.Select(r =>
    {
        var st = Stats(r.Times);
        return string.Join(",", ts, scale, userCount, itemCount, interactionCount, r.Mode, r.Times.Count,
            st.P50.ToString("F2", inv), st.P95.ToString("F2", inv), st.P99.ToString("F2", inv), st.Mean.ToString("F2", inv),
            r.Queries.ToString("F1", inv), rebuildMs, rebuildResult.Pairs);
    }).ToList();
    await File.AppendAllLinesAsync(csvPath, lines);

    const string evalHeader = "timestamp,scale,users,items,interactions,k,usersEvaluated,cfPrecision,cfRecall,cfNdcg,popPrecision,popRecall,popNdcg";
    var evalPath = Path.Combine(perfDir, "evaluation.csv");
    if (!File.Exists(evalPath)) await File.WriteAllTextAsync(evalPath, evalHeader + "\n");
    await File.AppendAllLinesAsync(evalPath, new[] { string.Join(",", ts, scale, userCount, itemCount, interactionCount, eval.K, eval.UsersEvaluated,
        eval.CollaborativeFiltering.Precision.ToString(inv), eval.CollaborativeFiltering.Recall.ToString(inv), eval.CollaborativeFiltering.Ndcg.ToString(inv),
        eval.PopularBaseline.Precision.ToString(inv), eval.PopularBaseline.Recall.ToString(inv), eval.PopularBaseline.Ndcg.ToString(inv)) });

    // ---------- console table ----------
    Console.WriteLine();
    Console.WriteLine("| Mode              | Users | p50 (ms) | p95 (ms) | p99 (ms) | Mean (ms) | DB queries/req |");
    Console.WriteLine("|-------------------|-------|----------|----------|----------|-----------|----------------|");
    foreach (var r in rows)
    {
        var st = Stats(r.Times);
        Console.WriteLine($"| {r.Mode,-17} | {r.Times.Count,5} | {st.P50,8:F2} | {st.P95,8:F2} | {st.P99,8:F2} | {st.Mean,9:F2} | {r.Queries,14:F1} |");
    }
    Console.WriteLine($"Rebuild: {rebuildMs} ms, {rebuildResult.Pairs} pairs");
    Console.WriteLine($"Evaluation @10: CF P={eval.CollaborativeFiltering.Precision} R={eval.CollaborativeFiltering.Recall} NDCG={eval.CollaborativeFiltering.Ndcg} | " +
                      $"popular P={eval.PopularBaseline.Precision} R={eval.PopularBaseline.Recall} NDCG={eval.PopularBaseline.Ndcg}");
    Console.WriteLine($"Saved: {csvPath}, {evalPath}");
}
