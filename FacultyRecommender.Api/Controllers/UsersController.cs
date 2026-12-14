using FacultyRecommender.Application.DTOs;
using FacultyRecommender.Application.Services;
using FacultyRecommender.Domain.Enums;
using FacultyRecommender.Infrastructure.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FacultyRecommender.Api.Controllers;

[ApiController]
[Route("api/users/me")]
[Authorize]
public class UsersController : ControllerBase
{
    private readonly IUserService _users;
    private readonly IKpiService _kpi;

    public UsersController(IUserService users, IKpiService kpi)
    {
        _users = users;
        _kpi = kpi;
    }

    /// <summary>GET /api/users/me — my profile with yearly KPI history</summary>
    [HttpGet]
    [ProducesResponseType(typeof(UserDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetProfile() =>
        Ok(await _users.GetProfileAsync(User.GetUserId()));

    /// <summary>PUT /api/users/me — update my profile (only the fields that are sent)</summary>
    [HttpPut]
    [ProducesResponseType(typeof(UserDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> UpdateProfile([FromBody] UpdateProfileRequest request) =>
        Ok(await _users.UpdateProfileAsync(User.GetUserId(), request));

    /// <summary>GET /api/users/me/history — my interactions, newest first, joined with item data</summary>
    [HttpGet("history")]
    [ProducesResponseType(typeof(PagedResult<HistoryEntryDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetHistory([FromQuery] InteractionType? type, [FromQuery] int page = 1, [FromQuery] int pageSize = 20) =>
        Ok(await _users.GetHistoryAsync(User.GetUserId(), type, page, pageSize));

    /// <summary>GET /api/users/me/kpi-gap — my KPIs of a year (default: current) compared with the norm of my position</summary>
    [HttpGet("kpi-gap")]
    [ProducesResponseType(typeof(KpiGapDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetKpiGap([FromQuery] int? year) =>
        Ok(await _kpi.GetGapAsync(User.GetUserId(), year));
}
