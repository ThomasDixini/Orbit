using Orbit.Api.Application.Routines;
using Orbit.Api.Domain.Routines;

namespace Orbit.Api.Endpoints;

/// <summary>Body of <c>PUT /routines/{routineId}/days/{date}/blocks/{blockId}/extension</c>.</summary>
public sealed record ExtendBlockRequest(int Minutes);

public sealed record BlockExtensionResponse(string RoutineId, string BlockId, int Minutes)
{
    public static BlockExtensionResponse From(BlockExtension extension) =>
        new(extension.RoutineId, extension.BlockId, extension.Minutes);
}

/// <summary>HTTP routes for the extra time a routine block gets on one day.</summary>
public static class BlockExtensionEndpoints
{
    private const string ExtensionPath = "/routines/{routineId}/days/{date}/blocks/{blockId}/extension";

    /// <summary>
    /// Maps <c>GET /block-extensions?date=</c> and <c>PUT</c>/<c>DELETE</c> of a block's extension.
    /// </summary>
    /// <example><code>app.MapBlockExtensionEndpoints();</code></example>
    public static IEndpointRouteBuilder MapBlockExtensionEndpoints(this IEndpointRouteBuilder routes)
    {
        routes.MapGet("/block-extensions", ListAsync);
        routes.MapPut(ExtensionPath, ExtendAsync);
        routes.MapDelete(ExtensionPath, RemoveAsync);
        return routes;
    }

    private static async Task<IResult> ListAsync(
        DateOnly date, ListBlockExtensions listBlockExtensions, CancellationToken cancellationToken)
    {
        var extensions = await listBlockExtensions.ExecuteAsync(date, cancellationToken);
        return Results.Ok(extensions.Select(BlockExtensionResponse.From));
    }

    private static async Task<IResult> ExtendAsync(
        string routineId, DateOnly date, string blockId, ExtendBlockRequest request, ExtendBlock extendBlock,
        CancellationToken cancellationToken)
    {
        var extension = await extendBlock.ExecuteAsync(routineId, blockId, date, request.Minutes, cancellationToken);
        return Results.Ok(BlockExtensionResponse.From(extension));
    }

    private static async Task<IResult> RemoveAsync(
        string routineId, DateOnly date, string blockId, RemoveBlockExtension removeBlockExtension,
        CancellationToken cancellationToken)
    {
        await removeBlockExtension.ExecuteAsync(routineId, blockId, date, cancellationToken);
        return Results.NoContent();
    }
}
