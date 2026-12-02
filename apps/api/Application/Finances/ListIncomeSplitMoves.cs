using Orbit.Api.Domain.Finances;

namespace Orbit.Api.Application.Finances;

/// <summary>Reads the money moved between income split parts in a month.</summary>
public sealed class ListIncomeSplitMoves(IIncomeSplitMoveRepository moves)
{
    /// <summary>
    /// The moves of the month, oldest first.
    /// </summary>
    /// <example><code>var november = await listIncomeSplitMoves.ExecuteAsync("2026-11", ct);</code></example>
    public Task<IReadOnlyList<IncomeSplitMove>> ExecuteAsync(string month, CancellationToken cancellationToken) =>
        moves.ListAsync(month, cancellationToken);
}
