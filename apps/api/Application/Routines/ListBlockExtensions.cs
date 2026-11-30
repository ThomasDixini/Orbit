using Orbit.Api.Domain.Routines;

namespace Orbit.Api.Application.Routines;

/// <summary>Reads the extra time blocks got on one day.</summary>
public sealed class ListBlockExtensions(IBlockExtensionRepository extensions)
{
    /// <summary>
    /// The extensions of the date.
    /// </summary>
    /// <example><code>var today = await listBlockExtensions.ExecuteAsync(new DateOnly(2026, 10, 27), ct);</code></example>
    public Task<IReadOnlyList<BlockExtension>> ExecuteAsync(DateOnly date, CancellationToken cancellationToken) =>
        extensions.ListAsync(date, cancellationToken);
}
