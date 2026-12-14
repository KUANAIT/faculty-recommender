using FacultyRecommender.Application.DTOs;
using FacultyRecommender.Domain.Entities;
using FacultyRecommender.Domain.Enums;

namespace FacultyRecommender.Application.Services;

public static class MappingExtensions
{
    // ---------- users ----------
    public static UserDto ToDto(this User u) => new(
        u.Id, u.Email, u.Role, u.Profile.ToDto(),
        u.KpiHistory.OrderBy(k => k.Year).Select(k => new KpiRecordDto(k.Year, k.Values)).ToList(),
        u.CreatedAt, u.LastLoginAt);

    public static FacultyProfileDto ToDto(this FacultyProfile p) => new(
        p.FullName, p.School, p.Department, p.Position, p.YearsOfExperience, p.TeachingLoadHours, p.ResearchAreas);

    // ---------- kpi ----------
    public static KpiNormDto ToDto(this KpiNorm n) => new(
        n.Position, n.Title, n.Targets, n.ValidFrom, n.UpdatedBy,
        n.History.Select(h => new NormRevisionDto(h.Targets, h.ValidFrom, h.ValidTo, h.ChangedBy)).ToList());

    // ---------- items ----------
    public static ItemDto ToDto(
        this Item i,
        double? score = null,
        bool isSaved = false,
        bool isApplied = false,
        bool isCompleted = false,
        int? userRating = null,
        Outcome? userOutcome = null) => new(
        i.Id, i.Type, i.Name, i.Description, i.Category, i.Tags, i.Cost, i.Deadline,
        i.KpiTargets.Select(k => new KpiImpactDto { Kpi = k.Kpi, ExpectedGain = k.ExpectedGain }).ToList(),
        i.Eligibility is { } e ? new EligibilityDto { MinPosition = e.MinPosition, MinYearsOfExperience = e.MinYearsOfExperience } : null,
        i.Journal is { } j ? new JournalDetailsDto
        {
            Quartile = j.Quartile, Publisher = j.Publisher, Issn = j.Issn, Indexing = j.Indexing,
            ReviewWeeks = j.ReviewWeeks, OpenAccess = j.OpenAccess
        } : null,
        i.Grant is { } g ? new GrantDetailsDto { Funder = g.Funder, FundingAmount = g.FundingAmount, DurationMonths = g.DurationMonths } : null,
        i.Course is { } c ? new CourseDetailsDto { Provider = c.Provider, Hours = c.Hours, Format = c.Format } : null,
        i.Conference is { } f ? new ConferenceDetailsDto { Location = f.Location, StartDate = f.StartDate, ScopusIndexed = f.ScopusIndexed } : null,
        i.Stats.ToDto(), i.CreatedAt, i.UpdatedAt, score,
        isSaved, isApplied, isCompleted, userRating, userOutcome);

    public static ItemStatsDto ToDto(this ItemStats s) =>
        new(s.Views, s.Saves, s.Applications, s.Completions, s.Successes, s.RatingCount, s.AvgRating);

    /// <summary>Copies a create/update request into the entity (Id, CreatedAt and Stats are kept).</summary>
    public static void ApplyTo(this UpsertItemRequest r, Item item)
    {
        var type = r.Type!.Value;
        item.Type = type;
        item.Name = r.Name.Trim();
        item.Description = r.Description.Trim();
        item.Category = r.Category;
        item.Tags = r.Tags?.Select(t => t.Trim().ToLowerInvariant()).Where(t => t.Length > 0).Distinct().ToList() ?? new();
        item.Cost = r.Cost;
        item.Deadline = r.Deadline?.ToUniversalTime();
        item.KpiTargets = r.KpiTargets.Select(k => new KpiImpact { Kpi = k.Kpi, ExpectedGain = k.ExpectedGain }).ToList();
        item.Eligibility = Eligibility.Create(r.Eligibility?.MinPosition, r.Eligibility?.MinYearsOfExperience);

        item.Journal = type == ItemType.Journal && r.Journal is { } j
            ? new JournalDetails
            {
                Quartile = j.Quartile.ToUpperInvariant(), Publisher = j.Publisher, Issn = j.Issn, Indexing = j.Indexing,
                ReviewWeeks = j.ReviewWeeks, OpenAccess = j.OpenAccess
            }
            : null;
        item.Grant = type == ItemType.Grant && r.Grant is { } g
            ? new GrantDetails { Funder = g.Funder, FundingAmount = g.FundingAmount, DurationMonths = g.DurationMonths }
            : null;
        item.Course = type == ItemType.Course && r.Course is { } c
            ? new CourseDetails { Provider = c.Provider, Hours = c.Hours, Format = c.Format }
            : null;
        item.Conference = type == ItemType.Conference && r.Conference is { } f
            ? new ConferenceDetails { Location = f.Location, StartDate = f.StartDate.ToUniversalTime(), ScopusIndexed = f.ScopusIndexed }
            : null;
    }

    // ---------- interactions ----------
    public static InteractionDto ToDto(this Interaction x) =>
        new(x.Id, x.UserId, x.ItemId, x.ItemType, x.Category, x.Type, x.Rating, x.Outcome, x.Note, x.Timestamp);
}
