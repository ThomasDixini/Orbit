using Orbit.Api.Application.Routines;
using Orbit.Api.Domain.Routines;

namespace Orbit.Api.Infrastructure.Sqlite;

/// <summary>Advances stored in <c>block_advances</c>.</summary>
public sealed class SqliteBlockAdvanceRepository(SqliteConnectionFactory connections) : IBlockAdvanceRepository
{
    private readonly SqliteBlockMinutesTable _table = new(connections, "block_advances");

    public async Task<IReadOnlyList<BlockAdvance>> ListAsync(DateOnly date, CancellationToken cancellationToken)
    {
        var rows = await _table.ListAsync(date, cancellationToken);
        return rows.Select(row => BlockAdvance.Restore(row.RoutineId, row.BlockId, row.Date, row.Minutes)).ToList();
    }

    public Task SaveAsync(BlockAdvance advance, CancellationToken cancellationToken) =>
        _table.SaveAsync(
            new BlockMinutesRow(advance.RoutineId, advance.BlockId, advance.Date, advance.Minutes), cancellationToken);

    public Task DeleteAsync(string routineId, string blockId, DateOnly date, CancellationToken cancellationToken) =>
        _table.DeleteAsync(routineId, blockId, date, cancellationToken);
}
