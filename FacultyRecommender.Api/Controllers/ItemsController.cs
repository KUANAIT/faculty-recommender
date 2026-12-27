using FacultyRecommender.Application.DTOs;
using FacultyRecommender.Application.Services;
using FacultyRecommender.Domain;
using FacultyRecommender.Domain.Enums;
using FacultyRecommender.Infrastructure.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FacultyRecommender.Api.Controllers;

[ApiController]
[Route("api/items")]
public class ItemsController : ControllerBase
{
    private readonly IItemService _items;
    private readonly IRecommendationService _recommendations;

    public ItemsController(IItemService items, IRecommendationService recommendations)
    {
        _items = items;
        _recommendations = recommendations;
    }

    /// <summary>GET /api/items — catalog, newest first, optional filter by type and category</summary>
    [HttpGet]
    [AllowAnonymous]
    [ProducesResponseType(typeof(PagedResult<ItemDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAll([FromQuery] ItemType? type, [FromQuery] string? category,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 20) =>
        Ok(await _items.ListAsync(type, category, page, pageSize));

    /// <summary>GET /api/items/search — search by text, type, category, KPI, quartile, cost, deadline, eligibility</summary>
    [HttpGet("search")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(PagedResult<ItemDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> Search([FromQuery] ItemSearchQuery query, CancellationToken cancellationToken) =>
        Ok(await _items.SearchAsync(query, User.GetUserIdOrNull(), cancellationToken));

    /// <summary>GET /api/items/{id} — item details; for a logged-in user a view is recorded</summary>
    [HttpGet("{id}")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(ItemDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiError), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetById(string id) =>
        Ok(await _items.GetAsync(id, User.GetUserIdOrNull()));

    /// <summary>GET /api/items/{id}/similar — similar opportunities based on collaborative filtering</summary>
    [HttpGet("{id}/similar")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(List<ItemDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiError), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetSimilar(string id, [FromQuery] int limit = 10) =>
        Ok(await _recommendations.GetSimilarItemsAsync(id, limit));

    /// <summary>GET /api/items/{id}/stats — funnel, conversion, rating distribution, monthly views</summary>
    [HttpGet("{id}/stats")]
    [Authorize]
    [ProducesResponseType(typeof(ItemStatisticsDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetStatistics(string id) =>
        Ok(await _items.GetStatisticsAsync(id));

    /// <summary>POST /api/items — create an item (manager, admin)</summary>
    [HttpPost]
    [Authorize(Roles = RoleNames.Staff)]
    [ProducesResponseType(typeof(ItemDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ApiError), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Create([FromBody] UpsertItemRequest request)
    {
        var item = await _items.CreateAsync(request);
        return CreatedAtAction(nameof(GetById), new { id = item.Id }, item);
    }

    /// <summary>PUT /api/items/{id} — replace an item (manager, admin), statistics are kept</summary>
    [HttpPut("{id}")]
    [Authorize(Roles = RoleNames.Staff)]
    [ProducesResponseType(typeof(ItemDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Update(string id, [FromBody] UpsertItemRequest request) =>
        Ok(await _items.UpdateAsync(id, request));

    /// <summary>DELETE /api/items/{id} — delete an item (admin), interaction history is kept</summary>
    [HttpDelete("{id}")]
    [Authorize(Roles = RoleNames.Admin)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(string id)
    {
        await _items.DeleteAsync(id);
        return NoContent();
    }
}
