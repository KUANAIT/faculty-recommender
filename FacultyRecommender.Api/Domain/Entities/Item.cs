using FacultyRecommender.Domain.Enums;

namespace FacultyRecommender.Domain.Entities;

/// <summary>
/// Collection "items": development opportunities (journal, grant, course, conference).
/// Common fields at the top level; exactly one type-specific sub-document is set (polymorphic pattern).
/// </summary>
public class Item : BaseEntity
{
    public ItemType Type { get; set; }
    public string Name { get; set; } = null!;
    public string Description { get; set; } = "";
    public string Category { get; set; } = "";
    public List<string> Tags { get; set; } = new();

    /// <summary>Price in USD (APC, course or registration fee). Null = free.</summary>
    public decimal? Cost { get; set; }

    /// <summary>Submission / application / enrolment deadline. Null = rolling.</summary>
    public DateTime? Deadline { get; set; }

    /// <summary>Which KPIs the item improves on success and by how much.</summary>
    public List<KpiImpact> KpiTargets { get; set; } = new();

    public Eligibility? Eligibility { get; set; }

    public JournalDetails? Journal { get; set; }
    public GrantDetails? Grant { get; set; }
    public CourseDetails? Course { get; set; }
    public ConferenceDetails? Conference { get; set; }

    /// <summary>Denormalized counters, updated atomically on every interaction.</summary>
    public ItemStats Stats { get; set; } = new();

    public bool IsOpenAt(DateTime utcNow) => Deadline is null || Deadline > utcNow;
}

public class KpiImpact
{
    public string Kpi { get; set; } = "";
    public double ExpectedGain { get; set; }
}

public class Eligibility
{
    public Position? MinPosition { get; set; }

    /// <summary>Numeric rank of MinPosition, stored so that search can filter with $lte.</summary>
    public int? MinPositionRank { get; set; }

    public int? MinYearsOfExperience { get; set; }

    public static Eligibility? Create(Position? minPosition, int? minYears) =>
        minPosition is null && minYears is null
            ? null
            : new Eligibility
            {
                MinPosition = minPosition,
                MinPositionRank = minPosition is null ? null : (int)minPosition,
                MinYearsOfExperience = minYears
            };
}

public class JournalDetails
{
    public string Quartile { get; set; } = "Q4";
    public string Publisher { get; set; } = "";
    public string Issn { get; set; } = "";
    public List<string> Indexing { get; set; } = new();
    public int ReviewWeeks { get; set; }
    public bool OpenAccess { get; set; }
}

public class GrantDetails
{
    public string Funder { get; set; } = "";
    public decimal FundingAmount { get; set; }
    public int DurationMonths { get; set; }
}

public class CourseDetails
{
    public string Provider { get; set; } = "";
    public int Hours { get; set; }
    public string Format { get; set; } = "online";
}

public class ConferenceDetails
{
    public string Location { get; set; } = "";
    public DateTime StartDate { get; set; }
    public bool ScopusIndexed { get; set; }
}

public class ItemStats
{
    public long Views { get; set; }
    public long Saves { get; set; }
    public long Applications { get; set; }
    public long Completions { get; set; }
    public long Successes { get; set; }
    public long RatingCount { get; set; }
    public double RatingSum { get; set; }
    public double AvgRating { get; set; }
}
