using FacultyRecommender.Domain.Enums;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace FacultyRecommender.Domain.Entities;

/// <summary>
/// Collection "kpi_norms": annual KPI targets per academic position (university KPI policy).
/// The position is the _id; previous versions are kept in the embedded History.
/// </summary>
public class KpiNorm
{
    [BsonId]
    [BsonRepresentation(BsonType.String)]
    public Position Position { get; set; }

    public string Title { get; set; } = "";
    public Dictionary<string, double> Targets { get; set; } = new();
    public DateTime ValidFrom { get; set; }
    public string UpdatedBy { get; set; } = "system";
    public List<NormRevision> History { get; set; } = new();
}

public class NormRevision
{
    public Dictionary<string, double> Targets { get; set; } = new();
    public DateTime ValidFrom { get; set; }
    public DateTime ValidTo { get; set; }
    public string ChangedBy { get; set; } = "";
}
