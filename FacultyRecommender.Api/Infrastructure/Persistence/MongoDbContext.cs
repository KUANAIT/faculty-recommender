using FacultyRecommender.Domain.Entities;
using FacultyRecommender.Domain.Enums;
using Microsoft.Extensions.Options;
using MongoDB.Bson;
using MongoDB.Bson.Serialization;
using MongoDB.Bson.Serialization.Conventions;
using MongoDB.Bson.Serialization.Serializers;
using MongoDB.Driver;

namespace FacultyRecommender.Infrastructure.Persistence;

public class MongoDbSettings
{
    public string ConnectionString { get; set; } = "";
    public string DatabaseName { get; set; } = "faculty_recommender";
}

public class MongoDbContext
{
    public const string UsersCollection = "users";
    public const string ItemsCollection = "items";
    public const string InteractionsCollection = "interactions";
    public const string KpiNormsCollection = "kpi_norms";
    public const string ItemSimilaritiesCollection = "item_similarities";

    public static readonly string[] AllCollections = { UsersCollection, ItemsCollection, InteractionsCollection, KpiNormsCollection, ItemSimilaritiesCollection };

    /// <summary>Event types allowed only once per (user, item) – enforced by a partial unique index.</summary>
    public static readonly InteractionType[] OncePerItemTypes =
        { InteractionType.Save, InteractionType.Apply, InteractionType.Complete, InteractionType.Rate };

    static MongoDbContext()
    {
        // camelCase field names, enums as strings, tolerate unknown fields, do not store nulls
        ConventionRegistry.Register("faculty-recommender", new ConventionPack
        {
            new CamelCaseElementNameConvention(),
            new EnumRepresentationConvention(BsonType.String),
            new IgnoreExtraElementsConvention(true),
            new IgnoreIfNullConvention(true)
        }, _ => true);

        // decimal as Decimal128 (the 2.x driver default is a string, which breaks $lte / $gte)
        BsonSerializer.RegisterSerializer(new DecimalSerializer(BsonType.Decimal128));
        BsonSerializer.RegisterSerializer(new NullableSerializer<decimal>(new DecimalSerializer(BsonType.Decimal128)));
    }

    public MongoDbContext(IOptions<MongoDbSettings> settings)
    {
        var clientSettings = MongoClientSettings.FromConnectionString(settings.Value.ConnectionString);
        // count database round-trips (used by the perf benchmark to show queries per request)
        clientSettings.ClusterConfigurator = cb => cb.Subscribe<MongoDB.Driver.Core.Events.CommandStartedEvent>(e =>
        {
            if (!IgnoredCommands.Contains(e.CommandName)) Interlocked.Increment(ref _commandCount);
        });
        var client = new MongoClient(clientSettings);
        Database = client.GetDatabase(settings.Value.DatabaseName);
    }

    private static readonly HashSet<string> IgnoredCommands = new(StringComparer.OrdinalIgnoreCase)
        { "hello", "isMaster", "ismaster", "ping", "saslStart", "saslContinue", "buildInfo", "endSessions", "killCursors" };
    private static long _commandCount;

    /// <summary>Number of database commands (find, aggregate, getMore, insert, update…) sent since start.</summary>
    public static long CommandCount => Interlocked.Read(ref _commandCount);

    public IMongoDatabase Database { get; }

    public IMongoCollection<User> Users => Database.GetCollection<User>(UsersCollection);
    public IMongoCollection<Item> Items => Database.GetCollection<Item>(ItemsCollection);
    public IMongoCollection<Interaction> Interactions => Database.GetCollection<Interaction>(InteractionsCollection);
    public IMongoCollection<KpiNorm> KpiNorms => Database.GetCollection<KpiNorm>(KpiNormsCollection);
    public IMongoCollection<ItemSimilarity> ItemSimilarities => Database.GetCollection<ItemSimilarity>(ItemSimilaritiesCollection);

    /// <summary>Creates all indexes (idempotent).</summary>
    public async Task EnsureIndexesAsync()
    {
        // ---------- users ----------
        await Users.Indexes.CreateManyAsync(new[]
        {
            // login, uniqueness on registration
            new CreateIndexModel<User>(Builders<User>.IndexKeys.Ascending(u => u.Email),
                new CreateIndexOptions { Name = "ux_email", Unique = true }),
            // faculty by department / position
            new CreateIndexModel<User>(Builders<User>.IndexKeys.Ascending(u => u.Profile.Department).Ascending(u => u.Profile.Position),
                new CreateIndexOptions { Name = "ix_department_position" })
        });

        // ---------- items ----------
        var itemKeys = Builders<Item>.IndexKeys;
        await Items.Indexes.CreateManyAsync(new[]
        {
            // full-text search, name weighted highest
            new CreateIndexModel<Item>(itemKeys.Text(i => i.Name).Text(i => i.Description).Text(i => i.Tags),
                new CreateIndexOptions
                {
                    Name = "tx_name_description_tags",
                    Weights = new BsonDocument { { "name", 10 }, { "tags", 5 }, { "description", 1 } }
                }),
            // catalog list / filtered search, newest first
            new CreateIndexModel<Item>(itemKeys.Ascending(i => i.Type).Ascending(i => i.Category).Descending(i => i.CreatedAt),
                new CreateIndexOptions { Name = "ix_type_category_created" }),
            // items that improve a KPI (multikey index on an array of sub-documents)
            new CreateIndexModel<Item>(itemKeys.Ascending("kpiTargets.kpi"),
                new CreateIndexOptions { Name = "ix_kpiTargets_kpi" }),
            // open opportunities, sort by deadline
            new CreateIndexModel<Item>(itemKeys.Ascending(i => i.Deadline),
                new CreateIndexOptions { Name = "ix_deadline" }),
            // journals by quartile (sparse: only journals have the field)
            new CreateIndexModel<Item>(itemKeys.Ascending("journal.quartile"),
                new CreateIndexOptions { Name = "ix_journal_quartile", Sparse = true }),
            // sort by rating / popularity
            new CreateIndexModel<Item>(itemKeys.Descending("stats.avgRating"),
                new CreateIndexOptions { Name = "ix_stats_avgRating" }),
            new CreateIndexModel<Item>(itemKeys.Descending("stats.views"),
                new CreateIndexOptions { Name = "ix_stats_views" })
        });

        // ---------- interactions ----------
        var interactionKeys = Builders<Interaction>.IndexKeys;
        await Interactions.Indexes.CreateManyAsync(new[]
        {
            // user history, newest first
            new CreateIndexModel<Interaction>(interactionKeys.Ascending(x => x.UserId).Descending(x => x.Timestamp),
                new CreateIndexOptions { Name = "ix_user_timestamp" }),
            // item statistics
            new CreateIndexModel<Interaction>(interactionKeys.Ascending(x => x.ItemId).Ascending(x => x.Type),
                new CreateIndexOptions { Name = "ix_item_type" }),
            // life-cycle checks + "at most once" guarantee, even for concurrent requests
            new CreateIndexModel<Interaction>(
                interactionKeys.Ascending(x => x.UserId).Ascending(x => x.ItemId).Ascending(x => x.Type),
                new CreateIndexOptions<Interaction>
                {
                    Name = "ux_user_item_type_once",
                    Unique = true,
                    PartialFilterExpression = Builders<Interaction>.Filter.In(x => x.Type, OncePerItemTypes)
                }),
            // "has the user interacted with the item at all?"
            new CreateIndexModel<Interaction>(interactionKeys.Ascending(x => x.UserId).Ascending(x => x.ItemId),
                new CreateIndexOptions { Name = "ix_user_item" }),
            // candidate filtering by type and naive on-the-fly similarity aggregations
            new CreateIndexModel<Interaction>(interactionKeys.Ascending(x => x.Type).Ascending(x => x.ItemId),
                new CreateIndexOptions { Name = "ix_type_item" })
        });

        // ---------- item_similarities ----------
        var similarityKeys = Builders<ItemSimilarity>.IndexKeys;
        await ItemSimilarities.Indexes.CreateManyAsync(new[]
        {
            // lookup by neighbor item ID (reverse similarity queries)
            new CreateIndexModel<ItemSimilarity>(similarityKeys.Ascending("neighbors.itemId"),
                new CreateIndexOptions { Name = "ix_neighbors_itemId" }),
            // monitoring and verification of rebuild runs
            new CreateIndexModel<ItemSimilarity>(similarityKeys.Descending(s => s.ComputedAt),
                new CreateIndexOptions { Name = "ix_computedAt" })
        });

        // kpi_norms: tiny collection, always read by _id – the default index is enough
    }
}
