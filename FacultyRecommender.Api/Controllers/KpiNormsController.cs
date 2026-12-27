using FacultyRecommender.Application.DTOs;
using FacultyRecommender.Application.Services;
using FacultyRecommender.Domain;
using FacultyRecommender.Domain.Enums;
using FacultyRecommender.Infrastructure.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FacultyRecommender.Api.Controllers;

[ApiController]
[Route("api/kpi-norms")]
[Authorize]
public class KpiNormsController : ControllerBase
{
    private readonly IKpiService _kpi;
    private readonly IRecommendationService _recs;

    public KpiNormsController(IKpiService kpi, IRecommendationService recs)
    {
        _kpi = kpi;
        _recs = recs;
    }

    /// <summary>GET /api/kpi-norms — KPI norms of all positions with change history (manager, admin)</summary>
    [HttpGet]
    [Authorize(Roles = RoleNames.Staff)]
    [ProducesResponseType(typeof(List<KpiNormDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAll() => Ok(await _kpi.GetNormsAsync());

    /// <summary>PUT /api/kpi-norms/{position} — change the targets of a position (admin); the old version goes to history</summary>
    /// <param name="position">assistant, seniorLecturer, associateProfessor or professor</param>
    [HttpPut("{position}")]
    [Authorize(Roles = RoleNames.Admin)]
    [ProducesResponseType(typeof(KpiNormDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Update(Position position, [FromBody] UpdateKpiNormRequest request)
    {
        var result = await _kpi.UpdateNormAsync(position, request, User.GetDisplayName());
        _recs.InvalidateAll();   // KPI boost depends on the norm -> drop cached recommendations and norms
        return Ok(result);
    }
}
