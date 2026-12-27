using System.Text.Json;
using System.Text.Json.Serialization;
using FacultyRecommender.Application.DTOs;
using FacultyRecommender.Application.Services;
using MongoDB.Driver;

namespace FacultyRecommender.Api.Middleware;

/// <summary>Converts exceptions to <see cref="ApiError"/> responses with the right status code.</summary>
public class ExceptionHandlingMiddleware
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    private readonly RequestDelegate _next;
    private readonly ILogger<ExceptionHandlingMiddleware> _logger;

    public ExceptionHandlingMiddleware(RequestDelegate next, ILogger<ExceptionHandlingMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await _next(context);
        }
        catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested)
        {
            // The client cancelled (new search text, page closed): not an error, and nobody reads the answer.
            context.Response.StatusCode = StatusCodes.Status499ClientClosedRequest;
        }
        catch (AppException ex)
        {
            await WriteAsync(context, ex.StatusCode, new ApiError(ex.Message, ex.Errors));
        }
        catch (MongoWriteException ex) when (ex.WriteError?.Category == ServerErrorCategory.DuplicateKey)
        {
            await WriteAsync(context, StatusCodes.Status409Conflict, new ApiError("Duplicate record."));
        }
        catch (TimeoutException ex)
        {
            _logger.LogError(ex, "MongoDB timeout");
            await WriteAsync(context, StatusCodes.Status503ServiceUnavailable,
                new ApiError("Database is not reachable. Check MongoDB__ConnectionString and the Atlas IP access list."));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unhandled error on {Path}", context.Request.Path);
            await WriteAsync(context, StatusCodes.Status500InternalServerError, new ApiError("Internal server error."));
        }
    }

    private static Task WriteAsync(HttpContext context, int status, ApiError error)
    {
        context.Response.StatusCode = status;
        return context.Response.WriteAsJsonAsync(error, JsonOptions);
    }
}
