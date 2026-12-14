using FacultyRecommender.Application.DTOs;
using FacultyRecommender.Application.Services;
using FacultyRecommender.Infrastructure.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FacultyRecommender.Api.Controllers;

[ApiController]
[Route("api/interactions")]
[Authorize]
public class InteractionsController : ControllerBase
{
    private readonly IInteractionService _interactions;

    public InteractionsController(IInteractionService interactions) => _interactions = interactions;

    /// <summary>
    /// POST /api/interactions — record view, save, apply, complete (outcome: success | fail) or rate (rating 1..5).
    /// A successful complete updates the user's KPI record for the current year.
    /// </summary>
    [HttpPost]
    [ProducesResponseType(typeof(InteractionResultDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ApiError), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ApiError), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ApiError), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Record([FromBody] RecordInteractionRequest request) =>
        StatusCode(StatusCodes.Status201Created, await _interactions.RecordAsync(User.GetUserId(), request));
}
