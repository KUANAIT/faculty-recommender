using System.ComponentModel.DataAnnotations;
using FacultyRecommender.Domain.Enums;

namespace FacultyRecommender.Application.DTOs;

// ========== COMMON ==========
public record ApiError(string Message, Dictionary<string, string[]>? Errors = null);

public record PagedResult<T>(IReadOnlyList<T> Items, int Page, int PageSize, long Total)
{
    public int TotalPages => PageSize == 0 ? 0 : (int)Math.Ceiling(Total / (double)PageSize);
}

// ========== AUTH ==========
public record RegisterRequest
{
    [Required, EmailAddress, StringLength(254)] public string Email { get; init; } = null!;
    [Required, StringLength(100, MinimumLength = 8)] public string Password { get; init; } = null!;
    [Required, StringLength(150)] public string FullName { get; init; } = null!;
    /// <summary>Computer Science, Information Systems, Electrical Engineering, Economics, Management, Finance, Pedagogy, Foreign Languages, Mathematics.</summary>
    [Required] public string Department { get; init; } = null!;
    [Required] public Position? Position { get; init; }
    [Range(0, 60)] public int YearsOfExperience { get; init; }
    [Range(0, 2000)] public int TeachingLoadHours { get; init; }
    [MaxLength(10)] public List<string>? ResearchAreas { get; init; }
}

public record LoginRequest
{
    [Required] public string Email { get; init; } = null!;
    [Required] public string Password { get; init; } = null!;
}

public record AuthResponse(string Token, DateTime ExpiresAt, UserDto User);

// ========== USERS ==========
public record UserDto(
    string Id,
    string Email,
    UserRole Role,
    FacultyProfileDto Profile,
    List<KpiRecordDto> KpiHistory,
    DateTime CreatedAt,
    DateTime? LastLoginAt);

public record FacultyProfileDto(
    string FullName,
    string School,
    string Department,
    Position Position,
    int YearsOfExperience,
    int TeachingLoadHours,
    List<string> ResearchAreas);

public record KpiRecordDto(int Year, Dictionary<string, double> Values);

/// <summary>Partial update: only fields that are sent are changed.</summary>
public record UpdateProfileRequest
{
    [StringLength(150, MinimumLength = 1)] public string? FullName { get; init; }
    public string? Department { get; init; }
    public Position? Position { get; init; }
    [Range(0, 60)] public int? YearsOfExperience { get; init; }
    [Range(0, 2000)] public int? TeachingLoadHours { get; init; }
    [MaxLength(10)] public List<string>? ResearchAreas { get; init; }
}

/// <summary>Row of the user administration list. KPI history and personal profile details are left out on purpose.</summary>
public record UserSummaryDto(
    string Id,
    string Email,
    string FullName,
    string Department,
    UserRole Role,
    DateTime? LastLoginAt);

public record UserListQuery
{
    /// <summary>Part of the name or e-mail, case-insensitive.</summary>
    [StringLength(100)] public string? Q { get; init; }
    public UserRole? Role { get; init; }
    [Range(1, int.MaxValue)] public int Page { get; init; } = 1;
    [Range(1, 100)] public int PageSize { get; init; } = 20;
}

public record UpdateUserRoleRequest
{
    /// <summary>faculty, manager or admin.</summary>
    [Required, EnumDataType(typeof(UserRole))] public UserRole? Role { get; init; }
}

public record HistoryEntryDto(
    string InteractionId,
    InteractionType Type,
    DateTime Timestamp,
    int? Rating,
    Outcome? Outcome,
    string? Note,
    string ItemId,
    string ItemName,
    ItemType ItemType,
    string Category);

// ========== KPI ==========
public record KpiNormDto(
    Position Position,
    string Title,
    Dictionary<string, double> Targets,
    DateTime ValidFrom,
    string UpdatedBy,
    List<NormRevisionDto> History);

public record NormRevisionDto(Dictionary<string, double> Targets, DateTime ValidFrom, DateTime ValidTo, string ChangedBy);

public record UpdateKpiNormRequest
{
    /// <summary>KPI key → annual target. Allowed keys: publications, q1q2Publications, grants, conferences, pdHours.</summary>
    [Required, MinLength(1)] public Dictionary<string, double> Targets { get; init; } = null!;
}

public record KpiGapDto(
    string UserId,
    string FullName,
    Position Position,
    int Year,
    bool IsPartialYear,
    List<KpiGapLineDto> Lines,
    int NormsMet,
    int NormsTotal,
    double OverallCompletionPercent,
    List<string> KpisToImprove,
    string? Hint);

public record KpiGapLineDto(
    string Kpi,
    string Description,
    double Target,
    double Actual,
    double Gap,
    double CompletionPercent,
    bool Met);

public record KpiChangeDto(string Kpi, double Before, double After);

// ========== ITEMS ==========
public record ItemDto(
    string Id,
    ItemType Type,
    string Name,
    string Description,
    string Category,
    List<string> Tags,
    decimal? Cost,
    DateTime? Deadline,
    List<KpiImpactDto> KpiTargets,
    EligibilityDto? Eligibility,
    JournalDetailsDto? Journal,
    GrantDetailsDto? Grant,
    CourseDetailsDto? Course,
    ConferenceDetailsDto? Conference,
    ItemStatsDto Stats,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    double? Score = null,
    bool IsSaved = false,
    bool IsApplied = false,
    bool IsCompleted = false,
    int? UserRating = null,
    Outcome? UserOutcome = null);

public record KpiImpactDto
{
    [Required] public string Kpi { get; init; } = null!;
    [Range(0.01, 10000)] public double ExpectedGain { get; init; }
}

public record EligibilityDto
{
    public Position? MinPosition { get; init; }
    [Range(0, 60)] public int? MinYearsOfExperience { get; init; }
}

public record JournalDetailsDto
{
    /// <summary>Q1, Q2, Q3 or Q4.</summary>
    [Required] public string Quartile { get; init; } = null!;
    [Required] public string Publisher { get; init; } = null!;
    public string Issn { get; init; } = "";
    public List<string> Indexing { get; init; } = new();
    [Range(1, 104)] public int ReviewWeeks { get; init; }
    public bool OpenAccess { get; init; }
}

public record GrantDetailsDto
{
    [Required] public string Funder { get; init; } = null!;
    [Range(1, 100_000_000)] public decimal FundingAmount { get; init; }
    [Range(1, 120)] public int DurationMonths { get; init; }
}

public record CourseDetailsDto
{
    [Required] public string Provider { get; init; } = null!;
    [Range(1, 2000)] public int Hours { get; init; }
    public string Format { get; init; } = "online";
}

public record ConferenceDetailsDto
{
    [Required] public string Location { get; init; } = null!;
    public DateTime StartDate { get; init; }
    public bool ScopusIndexed { get; init; }
}

public record ItemStatsDto(long Views, long Saves, long Applications, long Completions, long Successes, long RatingCount, double AvgRating);

/// <summary>Create / replace an item. Only the details object that matches Type is used.</summary>
public record UpsertItemRequest
{
    [Required] public ItemType? Type { get; init; }
    [Required, StringLength(200, MinimumLength = 3)] public string Name { get; init; } = null!;
    [Required, StringLength(2000)] public string Description { get; init; } = null!;
    [Required] public string Category { get; init; } = null!;
    [MaxLength(20)] public List<string>? Tags { get; init; }
    [Range(0, 1_000_000)] public decimal? Cost { get; init; }
    public DateTime? Deadline { get; init; }
    [Required, MinLength(1)] public List<KpiImpactDto> KpiTargets { get; init; } = null!;
    public EligibilityDto? Eligibility { get; init; }
    public JournalDetailsDto? Journal { get; init; }
    public GrantDetailsDto? Grant { get; init; }
    public CourseDetailsDto? Course { get; init; }
    public ConferenceDetailsDto? Conference { get; init; }
}

public record ItemSearchQuery
{
    /// <summary>Full-text query over name, tags and description; without a whole-word match, words are matched by their beginning.</summary>
    [StringLength(200)] public string? Q { get; init; }
    public ItemType? Type { get; init; }
    public string? Category { get; init; }
    /// <summary>Only items that improve this KPI, e.g. q1q2Publications.</summary>
    public string? Kpi { get; init; }
    /// <summary>Journal quartile: Q1..Q4.</summary>
    public string? Quartile { get; init; }
    [Range(0, 1_000_000)] public decimal? MaxCost { get; init; }
    /// <summary>Hide items whose deadline has passed.</summary>
    public bool OpenOnly { get; init; }
    /// <summary>Only items the current user is eligible for (requires a token).</summary>
    public bool EligibleOnly { get; init; }
    /// <summary>Default: relevance with a text query, otherwise newest.</summary>
    public ItemSortBy? Sort { get; init; }
    [Range(1, int.MaxValue)] public int Page { get; init; } = 1;
    [Range(1, 100)] public int PageSize { get; init; } = 20;
}

public record ItemStatisticsDto(
    string ItemId,
    string ItemName,
    FunnelDto Funnel,
    ConversionDto Conversion,
    RatingSummaryDto Rating,
    List<MonthlyCountDto> MonthlyViews,
    ItemStatsDto CachedCounters);

public record FunnelDto(long Views, long UniqueViewers, long Saves, long Applications, long Completions, long Successes);
public record ConversionDto(double ViewToApplyPercent, double ApplyToCompletePercent, double SuccessRatePercent);
public record RatingSummaryDto(double Average, long Count, Dictionary<int, long> Distribution);
public record MonthlyCountDto(string Month, long Count);

// ========== INTERACTIONS ==========
public record RecordInteractionRequest
{
    [Required] public string ItemId { get; init; } = null!;
    /// <summary>view, save, apply, complete or rate.</summary>
    [Required] public InteractionType? Type { get; init; }
    /// <summary>Required for rate: 1..5.</summary>
    [Range(1, 5)] public int? Rating { get; init; }
    /// <summary>Required for complete: success or fail.</summary>
    public Outcome? Outcome { get; init; }
    [StringLength(500)] public string? Note { get; init; }
}

public record InteractionDto(
    string Id,
    string UserId,
    string ItemId,
    ItemType ItemType,
    string Category,
    InteractionType Type,
    int? Rating,
    Outcome? Outcome,
    string? Note,
    DateTime Timestamp);

public record InteractionResultDto(InteractionDto Interaction, string Message, List<KpiChangeDto>? KpiChanges = null);

// ========== ANALYTICS ==========
public record DepartmentAnalyticsDto(int Year, KpiAggregateDto University, List<KpiAggregateDto> Departments);

/// <param name="NormCompliancePercent">Share of faculty meeting the norm of their position, per KPI.</param>
/// <param name="FullCompliancePercent">Share of faculty meeting all norms.</param>
public record KpiAggregateDto(
    string? School,
    string? Department,
    long FacultyCount,
    Dictionary<string, double> Averages,
    Dictionary<string, double> Totals,
    Dictionary<string, double> NormCompliancePercent,
    double FullCompliancePercent);

// ========== RECOMMENDATIONS ==========
public record RecommendationDto(
    ItemDto Item,
    double Score,
    string Reason,
    List<string> ClosesKpis);

public record RecommendationsResponse(
    string Strategy,
    DateTime GeneratedAt,
    bool FromCache,
    List<RecommendationDto> Items);

public record RebuildResultDto(
    int Items,
    int Pairs,
    long DurationMs,
    DateTime CompletedAt);

public record EvaluationMetricsDto(
    double Precision,
    double Recall,
    double Ndcg);

public record EvaluationResultDto(
    int K,
    int UsersEvaluated,
    int TestInteractionsCount,
    EvaluationMetricsDto CollaborativeFiltering,
    EvaluationMetricsDto PopularBaseline,
    long DurationMs);
