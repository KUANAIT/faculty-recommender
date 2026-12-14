namespace FacultyRecommender.Application.Services;

/// <summary>Expected business error, returned to the client as ApiError with the given status code.</summary>
public class AppException : Exception
{
    public AppException(int statusCode, string message, Dictionary<string, string[]>? errors = null) : base(message)
    {
        StatusCode = statusCode;
        Errors = errors;
    }

    public int StatusCode { get; }
    public Dictionary<string, string[]>? Errors { get; }

    public static AppException BadRequest(string message, Dictionary<string, string[]>? errors = null) => new(400, message, errors);
    public static AppException Unauthorized(string message) => new(401, message);
    public static AppException Forbidden(string message) => new(403, message);
    public static AppException NotFound(string message) => new(404, message);
    public static AppException Conflict(string message) => new(409, message);
}
