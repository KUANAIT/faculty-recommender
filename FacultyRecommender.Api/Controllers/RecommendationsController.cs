using FacultyRecommender.Application.DTOs;
using FacultyRecommender.Application.Services;
using FacultyRecommender.Domain;
using FacultyRecommender.Domain.Enums;
using FacultyRecommender.Infrastructure.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FacultyRecommender.Api.Controllers;

[ApiController]
[Route("api/recommendations")]
public class RecommendationsController : ControllerBase
{
    private readonly IRecommendationService _recommendations;

    public RecommendationsController(IRecommendationService recommendations)
    {
        _recommendations = recommendations;
    }

    /// <summary>GET /api/recommendations — personalized recommendations for current faculty member</summary>
    [HttpGet]
    [Authorize]
    [ProducesResponseType(typeof(RecommendationsResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiError), StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetRecommendations(
        [FromQuery] int limit = 10,
        [FromQuery] ItemType? type = null,
        [FromQuery] string mode = "precomputed") =>
        Ok(await _recommendations.GetRecommendationsAsync(User.GetUserId(), limit, type, mode));

    /// <summary>POST /api/recommendations/rebuild — recalculate item similarities (admin)</summary>
    [HttpPost("rebuild")]
    [Authorize(Roles = RoleNames.Admin)]
    [ProducesResponseType(typeof(RebuildResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiError), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ApiError), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> Rebuild() =>
        Ok(await _recommendations.RebuildSimilaritiesAsync());

    /// <summary>GET /api/recommendations/evaluate — offline evaluation against temporal split (admin)</summary>
    [HttpGet("evaluate")]
    [Authorize(Roles = RoleNames.Admin)]
    [ProducesResponseType(typeof(EvaluationResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiError), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ApiError), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> Evaluate([FromQuery] int k = 10) =>
        Ok(await _recommendations.EvaluateAsync(k));
}
