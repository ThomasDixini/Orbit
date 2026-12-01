using Orbit.Api.Application.Routines;
using Orbit.Api.Domain.Routines;

namespace Orbit.Api.Infrastructure.Sqlite;

/// <summary>Extensions stored in <c>block_extensions</c>.</summary>
public sealed class SqliteBlockExtensionRepository(SqliteConnectionFactory connections) : IBlockExtensionRepository
{
    private readonly SqliteBlockMinutesTable _table = new(connections, "block_extensions");

    public async Task<IReadOnlyList<BlockExtension>> ListAsync(DateOnly date, CancellationToken cancellationToken)
    {
        var rows = await _table.ListAsync(date, cancellationToken);
        return rows.Select(row => BlockExtension.Restore(row.RoutineId, row.BlockId, row.Date, row.Minutes)).ToList();
    }

    public Task SaveAsync(BlockExtension extension, CancellationToken cancellationToken) =>
        _table.SaveAsync(
            new BlockMinutesRow(extension.RoutineId, extension.BlockId, extension.Date, extension.Minutes), cancellationToken);

    public Task DeleteAsync(string routineId, string blockId, DateOnly date, CancellationToken cancellationToken) =>
        _table.DeleteAsync(routineId, blockId, date, cancellationToken);
}
