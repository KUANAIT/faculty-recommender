using FacultyRecommender.Application.DTOs;
using FacultyRecommender.Application.Services;
using FacultyRecommender.Domain;
using FacultyRecommender.Infrastructure.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FacultyRecommender.Api.Controllers;

[ApiController]
[Route("api/users")]
[Authorize(Roles = RoleNames.Admin)]
public class UserAdminController : ControllerBase
{
    private readonly IUserAdminService _users;

    public UserAdminController(IUserAdminService users) => _users = users;

    /// <summary>GET /api/users — accounts with their roles, optional filter by text and role (admin)</summary>
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<UserSummaryDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAll([FromQuery] UserListQuery query) =>
        Ok(await _users.ListAsync(query));

    /// <summary>PUT /api/users/{id}/role — change the role of another user (admin); their current token stops working</summary>
    [HttpPut("{id}/role")]
    [ProducesResponseType(typeof(UserSummaryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiError), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ApiError), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> ChangeRole(string id, [FromBody] UpdateUserRoleRequest request) =>
        Ok(await _users.ChangeRoleAsync(id, request.Role!.Value, User.GetUserId()));
}
