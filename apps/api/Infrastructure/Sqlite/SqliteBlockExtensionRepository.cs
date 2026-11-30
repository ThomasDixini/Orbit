using System.Globalization;
using Orbit.Api.Application.Routines;
using Orbit.Api.Domain.Routines;
using Microsoft.Data.Sqlite;

namespace Orbit.Api.Infrastructure.Sqlite;

/// <summary>
/// Extensions stored in <c>block_extensions</c>. Rows hold no foreign key to the routine or its block
/// rows: saving a routine rewrites those rows, and that must not drop the day's extra time.
/// </summary>
public sealed class SqliteBlockExtensionRepository(SqliteConnectionFactory connections) : IBlockExtensionRepository
{
    private const string DateFormat = "yyyy-MM-dd";

    public async Task<IReadOnlyList<BlockExtension>> ListAsync(DateOnly date, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        return await SqliteCommands.QueryAsync(
            lease.Connection,
            """
            SELECT routine_id, block_id, date, minutes
            FROM block_extensions WHERE user_id = $user AND date = $date ORDER BY rowid
            """,
            ToExtension,
            cancellationToken,
            ("$user", connections.UserId), ("$date", ToText(date)));
    }

    public async Task SaveAsync(BlockExtension extension, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        await SqliteCommands.ExecuteAsync(
            lease.Connection,
            """
            INSERT INTO block_extensions (user_id, routine_id, block_id, date, minutes)
            VALUES ($user, $routineId, $blockId, $date, $minutes)
            ON CONFLICT (user_id, routine_id, block_id, date) DO UPDATE SET minutes = excluded.minutes
            """,
            cancellationToken,
            ("$user", connections.UserId), ("$routineId", extension.RoutineId), ("$blockId", extension.BlockId),
            ("$date", ToText(extension.Date)), ("$minutes", extension.Minutes));
    }

    public async Task DeleteAsync(string routineId, string blockId, DateOnly date, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        await SqliteCommands.ExecuteAsync(
            lease.Connection,
            "DELETE FROM block_extensions WHERE user_id = $user AND routine_id = $routineId AND block_id = $blockId AND date = $date",
            cancellationToken,
            ("$user", connections.UserId), ("$routineId", routineId), ("$blockId", blockId), ("$date", ToText(date)));
    }

    private static BlockExtension ToExtension(SqliteDataReader reader) =>
        BlockExtension.Restore(
            reader.GetString(0),
            reader.GetString(1),
            DateOnly.ParseExact(reader.GetString(2), DateFormat, CultureInfo.InvariantCulture),
            reader.GetInt32(3));

    private static string ToText(DateOnly date) => date.ToString(DateFormat, CultureInfo.InvariantCulture);
}
