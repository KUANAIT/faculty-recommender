using Microsoft.AspNetCore.Authorization;
using Microsoft.OpenApi.Models;
using Swashbuckle.AspNetCore.SwaggerGen;

namespace FacultyRecommender.Infrastructure.Swagger;

/// <summary>Documents 401/403 responses for endpoints that require authorization.</summary>
public class AuthorizeOperationFilter : IOperationFilter
{
    public void Apply(OpenApiOperation operation, OperationFilterContext context)
    {
        var methodAttributes = context.MethodInfo.GetCustomAttributes(true);
        var classAttributes = context.MethodInfo.DeclaringType?.GetCustomAttributes(true) ?? Array.Empty<object>();

        if (methodAttributes.OfType<AllowAnonymousAttribute>().Any()) return;

        var authorize = methodAttributes.Concat(classAttributes).OfType<AuthorizeAttribute>().ToList();
        if (authorize.Count == 0) return;

        operation.Responses.TryAdd("401", new OpenApiResponse { Description = "Unauthorized – missing or invalid token" });
        var roles = authorize.Select(a => a.Roles).FirstOrDefault(r => !string.IsNullOrEmpty(r));
        if (roles is not null)
            operation.Responses.TryAdd("403", new OpenApiResponse { Description = $"Forbidden – required role: {roles.Replace(",", " or ")}" });
    }
}
