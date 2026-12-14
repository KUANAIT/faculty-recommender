using System.Security.Claims;
using FacultyRecommender.Application.Services;

namespace FacultyRecommender.Infrastructure.Security;

public static class ClaimsPrincipalExtensions
{
    public static string GetUserId(this ClaimsPrincipal user) =>
        user.GetUserIdOrNull() ?? throw AppException.Unauthorized("Authentication is required.");

    public static string? GetUserIdOrNull(this ClaimsPrincipal user) =>
        user.Identity?.IsAuthenticated == true ? user.FindFirstValue(ClaimTypes.NameIdentifier) : null;

    public static string GetDisplayName(this ClaimsPrincipal user) =>
        user.FindFirstValue(ClaimTypes.Name) ?? "admin";
}
