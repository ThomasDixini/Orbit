using Orbit.Api.Domain.Routines;

namespace Orbit.Api.Application.Routines;

/// <summary>Stores how much earlier routine blocks happen on given days.</summary>
public interface IBlockAdvanceRepository
{
    /// <summary>The advances of a day. <c>await advances.ListAsync(day, ct)</c></summary>
    Task<IReadOnlyList<BlockAdvance>> ListAsync(DateOnly date, CancellationToken cancellationToken);

    /// <summary>Stores an advance, replacing the block's one on that day. <c>await advances.SaveAsync(advance, ct)</c></summary>
    Task SaveAsync(BlockAdvance advance, CancellationToken cancellationToken);

    /// <summary>Removes a block's advance on a day, if it has one. <c>await advances.DeleteAsync("weekdays", "csharp", day, ct)</c></summary>
    Task DeleteAsync(string routineId, string blockId, DateOnly date, CancellationToken cancellationToken);
}
