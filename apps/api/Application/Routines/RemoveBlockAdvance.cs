namespace Orbit.Api.Application.Routines;

/// <summary>Puts a block back to its planned hours on one day.</summary>
public sealed class RemoveBlockAdvance(IBlockAdvanceRepository advances)
{
    /// <summary>
    /// Removes the advance; removing one that is not there succeeds.
    /// </summary>
    /// <example><code>await removeBlockAdvance.ExecuteAsync("weekdays", "csharp", day, ct);</code></example>
    public Task ExecuteAsync(string routineId, string blockId, DateOnly date, CancellationToken cancellationToken) =>
        advances.DeleteAsync(routineId, blockId, date, cancellationToken);
}
