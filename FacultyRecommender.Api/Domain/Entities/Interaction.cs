using FacultyRecommender.Domain.Enums;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace FacultyRecommender.Domain.Entities;

/// <summary>
/// Collection "interactions": append-only event log (referenced, not embedded – it grows without limit
/// and is queried both per user and per item). ItemType and Category are copied from the item
/// (extended reference) so analytics need no joins.
/// </summary>
public class Interaction
{
    [BsonId]
    [BsonRepresentation(BsonType.ObjectId)]
    public string Id { get; set; } = null!;

    [BsonRepresentation(BsonType.ObjectId)]
    public string UserId { get; set; } = null!;

    [BsonRepresentation(BsonType.ObjectId)]
    public string ItemId { get; set; } = null!;

    public ItemType ItemType { get; set; }
    public string Category { get; set; } = "";
    public InteractionType Type { get; set; }
    public int? Rating { get; set; }
    public Outcome? Outcome { get; set; }
    public string? Note { get; set; }
    public DateTime Timestamp { get; set; } = DateTime.UtcNow;

    public static Interaction Create(User user, Item item, InteractionType type, DateTime timestamp,
        int? rating = null, Outcome? outcome = null, string? note = null) => new()
    {
        UserId = user.Id,
        ItemId = item.Id,
        ItemType = item.Type,
        Category = item.Category,
        Type = type,
        Rating = rating,
        Outcome = outcome,
        Note = note,
        Timestamp = timestamp
    };
}
