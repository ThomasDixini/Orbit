using Orbit.Api.Domain.Routines;

namespace Orbit.Api.Application.Routines;

/// <summary>Reads which blocks happen earlier on one day.</summary>
public sealed class ListBlockAdvances(IBlockAdvanceRepository advances)
{
    /// <summary>
    /// The advances of the date.
    /// </summary>
    /// <example><code>var today = await listBlockAdvances.ExecuteAsync(new DateOnly(2026, 10, 27), ct);</code></example>
    public Task<IReadOnlyList<BlockAdvance>> ExecuteAsync(DateOnly date, CancellationToken cancellationToken) =>
        advances.ListAsync(date, cancellationToken);
}
