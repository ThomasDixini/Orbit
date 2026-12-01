using System.Globalization;
using Microsoft.Data.Sqlite;

namespace Orbit.Api.Infrastructure.Sqlite;

/// <summary>A block's minutes on one day, as a row of a day adjustment table.</summary>
internal sealed record BlockMinutesRow(string RoutineId, string BlockId, DateOnly Date, int Minutes);

/// <summary>
/// The queries shared by the tables that hold minutes per routine block and day. Rows hold no foreign
/// key to the routine or its block rows: saving a routine rewrites those rows, and that must not drop
/// the day's adjustments. <paramref name="table"/> is a constant of the caller, never user input.
/// </summary>
internal sealed class SqliteBlockMinutesTable(SqliteConnectionFactory connections, string table)
{
    private const string DateFormat = "yyyy-MM-dd";

    public async Task<IReadOnlyList<BlockMinutesRow>> ListAsync(DateOnly date, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        return await SqliteCommands.QueryAsync(
            lease.Connection,
            $"SELECT routine_id, block_id, date, minutes FROM {table} WHERE user_id = $user AND date = $date ORDER BY rowid",
            ToRow,
            cancellationToken,
            ("$user", connections.UserId), ("$date", ToText(date)));
    }

    public async Task SaveAsync(BlockMinutesRow row, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        await SqliteCommands.ExecuteAsync(
            lease.Connection,
            $"""
            INSERT INTO {table} (user_id, routine_id, block_id, date, minutes)
            VALUES ($user, $routineId, $blockId, $date, $minutes)
            ON CONFLICT (user_id, routine_id, block_id, date) DO UPDATE SET minutes = excluded.minutes
            """,
            cancellationToken,
            ("$user", connections.UserId), ("$routineId", row.RoutineId), ("$blockId", row.BlockId),
            ("$date", ToText(row.Date)), ("$minutes", row.Minutes));
    }

    public async Task DeleteAsync(string routineId, string blockId, DateOnly date, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        await SqliteCommands.ExecuteAsync(
            lease.Connection,
            $"DELETE FROM {table} WHERE user_id = $user AND routine_id = $routineId AND block_id = $blockId AND date = $date",
            cancellationToken,
            ("$user", connections.UserId), ("$routineId", routineId), ("$blockId", blockId), ("$date", ToText(date)));
    }

    private static BlockMinutesRow ToRow(SqliteDataReader reader) =>
        new(
            reader.GetString(0),
            reader.GetString(1),
            DateOnly.ParseExact(reader.GetString(2), DateFormat, CultureInfo.InvariantCulture),
            reader.GetInt32(3));

    private static string ToText(DateOnly date) => date.ToString(DateFormat, CultureInfo.InvariantCulture);
}
