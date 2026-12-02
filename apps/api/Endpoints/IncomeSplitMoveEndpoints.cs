using Orbit.Api.Application.Finances;
using Orbit.Api.Domain.Finances;

namespace Orbit.Api.Endpoints;

/// <summary>Body of <c>PUT /income-split/moves/{id}</c>.</summary>
public sealed record IncomeSplitMoveRequest(string Month, string FromPartId, string ToPartId, long AmountCents);

public sealed record IncomeSplitMoveResponse(string Id, string Month, string FromPartId, string ToPartId, long AmountCents)
{
    public static IncomeSplitMoveResponse From(IncomeSplitMove move) =>
        new(move.Id, move.Month, move.FromPartId, move.ToPartId, move.AmountCents);
}

/// <summary>HTTP routes for moving money between income split parts for one month.</summary>
public static class IncomeSplitMoveEndpoints
{
    private const string MovePath = "/income-split/moves/{id}";

    /// <summary>
    /// Maps <c>GET /income-split/moves?month=</c> and <c>PUT</c>/<c>DELETE</c> of a move.
    /// </summary>
    /// <example><code>app.MapIncomeSplitMoveEndpoints();</code></example>
    public static IEndpointRouteBuilder MapIncomeSplitMoveEndpoints(this IEndpointRouteBuilder routes)
    {
        routes.MapGet("/income-split/moves", ListAsync);
        routes.MapPut(MovePath, SaveAsync);
        routes.MapDelete(MovePath, RemoveAsync);
        return routes;
    }

    private static async Task<IResult> ListAsync(
        string month, ListIncomeSplitMoves listIncomeSplitMoves, CancellationToken cancellationToken)
    {
        var moves = await listIncomeSplitMoves.ExecuteAsync(month, cancellationToken);
        return Results.Ok(moves.Select(IncomeSplitMoveResponse.From));
    }

    private static async Task<IResult> SaveAsync(
        string id, IncomeSplitMoveRequest request, SaveIncomeSplitMove saveIncomeSplitMove,
        CancellationToken cancellationToken)
    {
        var command = new SaveIncomeSplitMoveCommand(
            id, request.Month, request.FromPartId, request.ToPartId, request.AmountCents);
        var move = await saveIncomeSplitMove.ExecuteAsync(command, cancellationToken);
        return Results.Ok(IncomeSplitMoveResponse.From(move));
    }

    private static async Task<IResult> RemoveAsync(
        string id, RemoveIncomeSplitMove removeIncomeSplitMove, CancellationToken cancellationToken)
    {
        await removeIncomeSplitMove.ExecuteAsync(id, cancellationToken);
        return Results.NoContent();
    }
}
