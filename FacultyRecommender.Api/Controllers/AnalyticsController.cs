using FacultyRecommender.Application.DTOs;
using FacultyRecommender.Application.Services;
using FacultyRecommender.Domain;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FacultyRecommender.Api.Controllers;

[ApiController]
[Route("api/analytics")]
[Authorize(Roles = RoleNames.Staff)]
public class AnalyticsController : ControllerBase
{
    private readonly IAnalyticsService _analytics;

    public AnalyticsController(IAnalyticsService analytics) => _analytics = analytics;

    /// <summary>GET /api/analytics/departments — KPIs by department and for the university with norm compliance (default: last complete year; manager, admin)</summary>
    [HttpGet("departments")]
    [ProducesResponseType(typeof(DepartmentAnalyticsDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetDepartments([FromQuery] int? year) =>
        Ok(await _analytics.GetDepartmentAnalyticsAsync(year ?? DateTime.UtcNow.Year - 1));
}
