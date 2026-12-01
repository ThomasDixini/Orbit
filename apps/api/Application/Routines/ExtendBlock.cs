using Orbit.Api.Domain.Routines;

namespace Orbit.Api.Application.Routines;

/// <summary>
/// Gives a block extra time on one day. Extending it again replaces the previous extension, so a
/// retried request is harmless.
/// </summary>
public sealed class ExtendBlock(IBlockExtensionRepository extensions, IRoutineRepository routines)
{
    /// <summary>
    /// Validates the extension, checks the routine has the block and stores it.
    /// </summary>
    /// <example><code>await extendBlock.ExecuteAsync("weekdays", "csharp", day, 30, ct);</code></example>
    public async Task<BlockExtension> ExecuteAsync(
        string routineId, string blockId, DateOnly date, int minutes, CancellationToken cancellationToken)
    {
        var extension = BlockExtension.Create(routineId, blockId, date, minutes);
        await routines.RequireBlockAsync(routineId, blockId, cancellationToken);
        await extensions.SaveAsync(extension, cancellationToken);
        return extension;
    }
}
