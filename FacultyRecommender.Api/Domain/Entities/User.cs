using FacultyRecommender.Domain.Enums;

namespace FacultyRecommender.Domain.Entities;

/// <summary>
/// Collection "users". Profile and yearly KPI history are embedded:
/// they are always read together with the user and the history is bounded (one record per year).
/// </summary>
public class User : BaseEntity
{
    public string Email { get; set; } = null!;
    public string PasswordHash { get; set; } = null!;
    public UserRole Role { get; set; } = UserRole.Faculty;
    public FacultyProfile Profile { get; set; } = new();
    public List<KpiRecord> KpiHistory { get; set; } = new();
    public DateTime? LastLoginAt { get; set; }

    public KpiRecord? GetKpiRecord(int year) => KpiHistory.FirstOrDefault(k => k.Year == year);
}

public class FacultyProfile
{
    public string FullName { get; set; } = "";
    public string School { get; set; } = "";
    public string Department { get; set; } = "";
    public Position Position { get; set; } = Position.Assistant;
    public int YearsOfExperience { get; set; }
    public int TeachingLoadHours { get; set; }
    public List<string> ResearchAreas { get; set; } = new();
}

/// <summary>Achieved KPI values for one calendar year (KPI key → value).</summary>
public class KpiRecord
{
    public int Year { get; set; }
    public Dictionary<string, double> Values { get; set; } = new();

    public double Get(string kpi) => Values.GetValueOrDefault(kpi);
}
