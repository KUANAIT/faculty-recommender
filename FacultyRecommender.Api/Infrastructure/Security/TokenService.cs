using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using FacultyRecommender.Domain;
using FacultyRecommender.Domain.Entities;
using FacultyRecommender.Domain.Enums;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace FacultyRecommender.Infrastructure.Security;

public interface ITokenService
{
    (string Token, DateTime ExpiresAt) GenerateToken(User user);
}

public class TokenService : ITokenService
{
    private readonly JwtSettings _settings;

    public TokenService(IOptions<JwtSettings> settings) => _settings = settings.Value;

    public (string Token, DateTime ExpiresAt) GenerateToken(User user)
    {
        var expires = DateTime.UtcNow.AddMinutes(_settings.ExpiresMinutes);
        var claims = new[]
        {
            new Claim(ClaimTypes.NameIdentifier, user.Id),
            new Claim(ClaimTypes.Email, user.Email),
            new Claim(ClaimTypes.Name, user.Profile.FullName),
            new Claim(ClaimTypes.Role, user.Role == UserRole.Admin ? RoleNames.Admin : RoleNames.Faculty)
        };

        var token = new JwtSecurityToken(
            issuer: _settings.Issuer,
            audience: _settings.Audience,
            claims: claims,
            expires: expires,
            signingCredentials: new SigningCredentials(SigningKey(_settings), SecurityAlgorithms.HmacSha256));

        return (new JwtSecurityTokenHandler().WriteToken(token), expires);
    }

    public static TokenValidationParameters CreateValidationParameters(JwtSettings s) => new()
    {
        ValidateIssuer = true,
        ValidIssuer = s.Issuer,
        ValidateAudience = true,
        ValidAudience = s.Audience,
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = SigningKey(s),
        ValidateLifetime = true,
        ClockSkew = TimeSpan.FromMinutes(1)
    };

    private static SymmetricSecurityKey SigningKey(JwtSettings s) => new(Encoding.UTF8.GetBytes(s.Secret));
}
