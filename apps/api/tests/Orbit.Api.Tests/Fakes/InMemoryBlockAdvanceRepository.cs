using Orbit.Api.Application.Routines;
using Orbit.Api.Domain.Routines;

namespace Orbit.Api.Tests.Fakes;

public sealed class InMemoryBlockAdvanceRepository : IBlockAdvanceRepository
{
    private readonly List<BlockAdvance> _advances = [];

    public Task<IReadOnlyList<BlockAdvance>> ListAsync(DateOnly date, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<BlockAdvance>>(_advances.Where(item => item.Date == date).ToList());

    public Task SaveAsync(BlockAdvance extension, CancellationToken cancellationToken)
    {
        Remove(extension.RoutineId, extension.BlockId, extension.Date);
        _advances.Add(extension);
        return Task.CompletedTask;
    }

    public Task DeleteAsync(string routineId, string blockId, DateOnly date, CancellationToken cancellationToken)
    {
        Remove(routineId, blockId, date);
        return Task.CompletedTask;
    }

    private void Remove(string routineId, string blockId, DateOnly date) =>
        _advances.RemoveAll(item => item.RoutineId == routineId && item.BlockId == blockId && item.Date == date);
}
