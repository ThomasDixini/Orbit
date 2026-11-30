using Orbit.Api.Domain.Routines;

namespace Orbit.Api.Application.Routines;

/// <summary>Stores the extra time routine blocks got on given days.</summary>
public interface IBlockExtensionRepository
{
    /// <summary>The extensions of a day. <c>await extensions.ListAsync(day, ct)</c></summary>
    Task<IReadOnlyList<BlockExtension>> ListAsync(DateOnly date, CancellationToken cancellationToken);

    /// <summary>Stores an extension, replacing the block's one on that day. <c>await extensions.SaveAsync(extension, ct)</c></summary>
    Task SaveAsync(BlockExtension extension, CancellationToken cancellationToken);

    /// <summary>Removes a block's extension on a day, if it has one. <c>await extensions.DeleteAsync("weekdays", "csharp", day, ct)</c></summary>
    Task DeleteAsync(string routineId, string blockId, DateOnly date, CancellationToken cancellationToken);
}
