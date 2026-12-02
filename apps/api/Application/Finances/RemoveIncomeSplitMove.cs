namespace Orbit.Api.Application.Finances;

/// <summary>Puts back the money an income split move had taken from a part for its month.</summary>
public sealed class RemoveIncomeSplitMove(IIncomeSplitMoveRepository moves)
{
    /// <summary>
    /// Removes the move; removing one that is not there succeeds.
    /// </summary>
    /// <example><code>await removeIncomeSplitMove.ExecuteAsync("m1", ct);</code></example>
    public Task ExecuteAsync(string id, CancellationToken cancellationToken) =>
        moves.DeleteAsync(id, cancellationToken);
}
