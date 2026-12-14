namespace FacultyRecommender.Infrastructure.Security;

public class JwtSettings
{
    public const int MinSecretLength = 32;

    public string Secret { get; set; } = "";
    public string Issuer { get; set; } = "FacultyRecommender";
    public string Audience { get; set; } = "FacultyRecommenderClients";
    public int ExpiresMinutes { get; set; } = 240;
}
