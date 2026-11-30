namespace Orbit.Api.Application.Routines;

/// <summary>Puts a block back to its planned length on one day.</summary>
public sealed class RemoveBlockExtension(IBlockExtensionRepository extensions)
{
    /// <summary>
    /// Removes the extension; removing one that is not there succeeds.
    /// </summary>
    /// <example><code>await removeBlockExtension.ExecuteAsync("weekdays", "csharp", day, ct);</code></example>
    public Task ExecuteAsync(string routineId, string blockId, DateOnly date, CancellationToken cancellationToken) =>
        extensions.DeleteAsync(routineId, blockId, date, cancellationToken);
}
