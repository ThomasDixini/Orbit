using Orbit.Api.Application.Routines;
using Orbit.Api.Domain.Routines;

namespace Orbit.Api.Endpoints;

/// <summary>Body of <c>PUT /routines/{routineId}/days/{date}/blocks/{blockId}/advance</c>.</summary>
public sealed record AdvanceBlockRequest(int Minutes);

public sealed record BlockAdvanceResponse(string RoutineId, string BlockId, int Minutes)
{
    public static BlockAdvanceResponse From(BlockAdvance advance) =>
        new(advance.RoutineId, advance.BlockId, advance.Minutes);
}

/// <summary>HTTP routes for moving a routine block earlier on one day.</summary>
public static class BlockAdvanceEndpoints
{
    private const string AdvancePath = "/routines/{routineId}/days/{date}/blocks/{blockId}/advance";

    /// <summary>
    /// Maps <c>GET /block-advances?date=</c> and <c>PUT</c>/<c>DELETE</c> of a block's advance.
    /// </summary>
    /// <example><code>app.MapBlockAdvanceEndpoints();</code></example>
    public static IEndpointRouteBuilder MapBlockAdvanceEndpoints(this IEndpointRouteBuilder routes)
    {
        routes.MapGet("/block-advances", ListAsync);
        routes.MapPut(AdvancePath, AdvanceAsync);
        routes.MapDelete(AdvancePath, RemoveAsync);
        return routes;
    }

    private static async Task<IResult> ListAsync(
        DateOnly date, ListBlockAdvances listBlockAdvances, CancellationToken cancellationToken)
    {
        var advances = await listBlockAdvances.ExecuteAsync(date, cancellationToken);
        return Results.Ok(advances.Select(BlockAdvanceResponse.From));
    }

    private static async Task<IResult> AdvanceAsync(
        string routineId, DateOnly date, string blockId, AdvanceBlockRequest request, AdvanceBlock advanceBlock,
        CancellationToken cancellationToken)
    {
        var advance = await advanceBlock.ExecuteAsync(routineId, blockId, date, request.Minutes, cancellationToken);
        return Results.Ok(BlockAdvanceResponse.From(advance));
    }

    private static async Task<IResult> RemoveAsync(
        string routineId, DateOnly date, string blockId, RemoveBlockAdvance removeBlockAdvance,
        CancellationToken cancellationToken)
    {
        await removeBlockAdvance.ExecuteAsync(routineId, blockId, date, cancellationToken);
        return Results.NoContent();
    }
}
