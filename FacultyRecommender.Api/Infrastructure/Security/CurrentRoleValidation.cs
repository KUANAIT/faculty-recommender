using System.Security.Claims;
using FacultyRecommender.Application.Services;
using FacultyRecommender.Domain;
using Microsoft.AspNetCore.Authentication.JwtBearer;

namespace FacultyRecommender.Infrastructure.Security;

/// <summary>
/// A JWT carries the role it was issued with and stays valid for hours. This check compares that
/// claim with the stored role, so a demoted user loses access at once instead of at token expiry.
/// </summary>
public static class CurrentRoleValidation
{
    public static async Task ValidateAsync(TokenValidatedContext context)
    {
        var userId = context.Principal?.FindFirstValue(ClaimTypes.NameIdentifier);
        var tokenRole = context.Principal?.FindFirstValue(ClaimTypes.Role);
        var users = context.HttpContext.RequestServices.GetRequiredService<IUserAdminService>();

        var role = userId is null ? null : await users.GetCurrentRoleAsync(userId);
        if (role is null || RoleNames.From(role.Value) != tokenRole)
            context.Fail("The account was removed or its role has changed. Sign in again.");
    }
}
