using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace FacultyRecommender.Domain.Entities;

/// <summary>
/// Precomputed item-to-item collaborative filtering similarities.
/// Holds top-K (K=30) nearest neighbors with at least 2 co-users.
/// </summary>
public class ItemSimilarity
{
    [BsonId]
    [BsonRepresentation(BsonType.ObjectId)]
    public string ItemId { get; set; } = null!;

    public List<SimilarItemNeighbor> Neighbors { get; set; } = new();

    public DateTime ComputedAt { get; set; } = DateTime.UtcNow;
}

public class SimilarItemNeighbor
{
    [BsonRepresentation(BsonType.ObjectId)]
    public string ItemId { get; set; } = null!;

    public double Score { get; set; }

    public int CoUsers { get; set; }
}
