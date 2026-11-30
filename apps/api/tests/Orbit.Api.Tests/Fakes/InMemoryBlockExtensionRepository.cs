using Orbit.Api.Application.Routines;
using Orbit.Api.Domain.Routines;

namespace Orbit.Api.Tests.Fakes;

public sealed class InMemoryBlockExtensionRepository : IBlockExtensionRepository
{
    private readonly List<BlockExtension> _extensions = [];

    public Task<IReadOnlyList<BlockExtension>> ListAsync(DateOnly date, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<BlockExtension>>(_extensions.Where(item => item.Date == date).ToList());

    public Task SaveAsync(BlockExtension extension, CancellationToken cancellationToken)
    {
        Remove(extension.RoutineId, extension.BlockId, extension.Date);
        _extensions.Add(extension);
        return Task.CompletedTask;
    }

    public Task DeleteAsync(string routineId, string blockId, DateOnly date, CancellationToken cancellationToken)
    {
        Remove(routineId, blockId, date);
        return Task.CompletedTask;
    }

    private void Remove(string routineId, string blockId, DateOnly date) =>
        _extensions.RemoveAll(item => item.RoutineId == routineId && item.BlockId == blockId && item.Date == date);
}
