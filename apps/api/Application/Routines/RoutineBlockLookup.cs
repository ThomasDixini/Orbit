namespace Orbit.Api.Application.Routines;

/// <summary>Checks the blocks that day adjustments point at.</summary>
internal static class RoutineBlockLookup
{
    /// <summary>
    /// Fails when the routine does not exist or has no such block.
    /// </summary>
    /// <example><code>await routines.RequireBlockAsync("weekdays", "csharp", ct);</code></example>
    public static async Task RequireBlockAsync(
        this IRoutineRepository routines, string routineId, string blockId, CancellationToken cancellationToken)
    {
        var routine = await routines.FindAsync(routineId, cancellationToken)
            ?? throw ResourceNotFoundException.For("routine", routineId);
        if (routine.Blocks.All(block => block.Id != blockId))
        {
            throw ResourceNotFoundException.For($"block of routine \"{routine.Id}\"", blockId);
        }
    }
}
