using FacultyRecommender.Domain.Enums;

namespace FacultyRecommender.Domain;

/// <summary>KPI identifiers (keys of KPI dictionaries in users, items and kpi_norms).</summary>
public static class KpiKeys
{
    public const string Publications = "publications";
    public const string Q1Q2Publications = "q1q2Publications";
    public const string Citations = "citations";
    public const string Grants = "grants";
    public const string Conferences = "conferences";
    public const string PdHours = "pdHours";

    public static readonly string[] All = { Publications, Q1Q2Publications, Citations, Grants, Conferences, PdHours };

    /// <summary>KPIs that can have a norm (citations are tracked but not normed).</summary>
    public static readonly string[] Normed = { Publications, Q1Q2Publications, Grants, Conferences, PdHours };

    public static readonly Dictionary<string, string> Descriptions = new()
    {
        [Publications] = "Scopus/WoS-indexed publications",
        [Q1Q2Publications] = "Publications in Q1/Q2 journals",
        [Citations] = "Citations received",
        [Grants] = "Funded research grant projects",
        [Conferences] = "Conference presentations",
        [PdHours] = "Professional development hours"
    };

    public static bool IsValid(string? key) => key is not null && All.Contains(key);
}

public record Department(string School, string Name, string Category);

/// <summary>Structure of the (synthetic) university. Category = research field used for items.</summary>
public static class UniversityStructure
{
    public static readonly Department[] Departments =
    {
        new("School of IT and Engineering", "Computer Science", "Computer Science"),
        new("School of IT and Engineering", "Information Systems", "Data Science"),
        new("School of IT and Engineering", "Electrical Engineering", "Engineering"),
        new("School of Business", "Economics", "Economics"),
        new("School of Business", "Management", "Management"),
        new("School of Business", "Finance", "Finance"),
        new("School of Education and Humanities", "Pedagogy", "Education"),
        new("School of Education and Humanities", "Foreign Languages", "Linguistics"),
        new("School of Natural Sciences", "Mathematics", "Mathematics")
    };

    public static readonly string[] Categories = Departments.Select(d => d.Category).Distinct().ToArray();

    public static Department? FindDepartment(string? name) =>
        Departments.FirstOrDefault(d => string.Equals(d.Name, name, StringComparison.OrdinalIgnoreCase));

    public static bool IsValidCategory(string? category) => category is not null && Categories.Contains(category);
}

public static class JournalQuartiles
{
    public static readonly string[] All = { "Q1", "Q2", "Q3", "Q4" };
    public static bool IsValid(string? q) => q is not null && All.Contains(q.ToUpperInvariant());
    public static bool IsTopTier(string q) => q is "Q1" or "Q2";
}

public static class RoleNames
{
    public const string Faculty = "faculty";
    public const string Manager = "manager";
    public const string Admin = "admin";

    /// <summary>Value for [Authorize(Roles = ...)]: manager or admin.</summary>
    public const string Staff = Manager + "," + Admin;

    public static string From(UserRole role) => role switch
    {
        UserRole.Admin => Admin,
        UserRole.Manager => Manager,
        UserRole.Faculty => Faculty,
        _ => throw new ArgumentOutOfRangeException(nameof(role), role, "Role has no claim name.")
    };
}

public static class PositionExtensions
{
    public static string Title(this Position position) => position switch
    {
        Position.Assistant => "Assistant / Lecturer",
        Position.SeniorLecturer => "Senior Lecturer",
        Position.AssociateProfessor => "Associate Professor",
        Position.Professor => "Professor",
        _ => position.ToString()
    };
}
