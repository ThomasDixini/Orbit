using Orbit.Api.Application;
using Orbit.Api.Application.Backups;
using Orbit.Api.Application.Users;
using Orbit.Api.Domain;
using Microsoft.AspNetCore.Diagnostics;

namespace Orbit.Api.Endpoints;

/// <summary>
/// Turns malformed requests and broken business rules into 400, a sign-up on a server closed to them into
/// 403, missing records into 404 and creates
/// that clash with a stored record into 409 problem
/// responses (in Development, minimal APIs throw on malformed bodies instead of answering 400 themselves).
/// </summary>
internal sealed class BusinessExceptionHandler(
    IProblemDetailsService problemDetails,
    ILogger<BusinessExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        var statusCode = StatusCodeFor(exception);
        if (statusCode is null) return false;

        var methodForLog = SanitizeForLog(httpContext.Request.Method);
        var pathForLog = SanitizeForLog(httpContext.Request.Path.ToString());
        var reasonForLog = SanitizeForLog(exception.Message);

        logger.LogWarning("Rejected {Method} {Path}: {Reason}",
            methodForLog, pathForLog, reasonForLog);
        httpContext.Response.StatusCode = statusCode.Value;
        return await problemDetails.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            Exception = exception,
            ProblemDetails = { Status = statusCode, Detail = exception.Message },
        });
    }

    private static string SanitizeForLog(string? value) =>
        (value ?? string.Empty).Replace("\r", string.Empty).Replace("\n", string.Empty);

    private static int? StatusCodeFor(Exception exception) => exception switch
    {
        DomainRuleException => StatusCodes.Status400BadRequest,
        InvalidBackupException => StatusCodes.Status400BadRequest,
        UnauthorizedException => StatusCodes.Status401Unauthorized,
        RegistrationClosedException => StatusCodes.Status403Forbidden,
        ResourceNotFoundException => StatusCodes.Status404NotFound,
        ConflictException => StatusCodes.Status409Conflict,
        BadHttpRequestException badRequest => badRequest.StatusCode,
        _ => null,
    };
}
