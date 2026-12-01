using Orbit.Api.Domain.Routines;

namespace Orbit.Api.Application.Routines;

/// <summary>
/// Moves a block earlier on one day. Advancing it again replaces the previous advance, so a retried
/// request is harmless.
/// </summary>
public sealed class AdvanceBlock(IBlockAdvanceRepository advances, IRoutineRepository routines)
{
    /// <summary>
    /// Validates the advance, checks the routine has the block and stores it.
    /// </summary>
    /// <example><code>await advanceBlock.ExecuteAsync("weekdays", "csharp", day, 30, ct);</code></example>
    public async Task<BlockAdvance> ExecuteAsync(
        string routineId, string blockId, DateOnly date, int minutes, CancellationToken cancellationToken)
    {
        var advance = BlockAdvance.Create(routineId, blockId, date, minutes);
        await routines.RequireBlockAsync(routineId, blockId, cancellationToken);
        await advances.SaveAsync(advance, cancellationToken);
        return advance;
    }
}
