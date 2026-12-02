using Microsoft.Data.Sqlite;
using Orbit.Api.Application.Finances;
using Orbit.Api.Domain.Finances;

namespace Orbit.Api.Infrastructure.Sqlite;

/// <summary>
/// Moves stored in <c>income_split_moves</c>. Rows hold no foreign key to the plan's parts: saving the
/// plan rewrites those rows, and that must not drop the moves of past months.
/// </summary>
public sealed class SqliteIncomeSplitMoveRepository(SqliteConnectionFactory connections) : IIncomeSplitMoveRepository
{
    public async Task<IReadOnlyList<IncomeSplitMove>> ListAsync(string month, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        return await SqliteCommands.QueryAsync(
            lease.Connection,
            """
            SELECT id, month, from_part_id, to_part_id, amount_cents FROM income_split_moves
            WHERE user_id = $user AND month = $month ORDER BY rowid
            """,
            ToMove,
            cancellationToken,
            ("$user", connections.UserId), ("$month", month));
    }

    public async Task SaveAsync(IncomeSplitMove move, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        await SqliteCommands.ExecuteAsync(
            lease.Connection,
            """
            INSERT INTO income_split_moves (user_id, id, month, from_part_id, to_part_id, amount_cents)
            VALUES ($user, $id, $month, $from, $to, $amount)
            ON CONFLICT (user_id, id) DO UPDATE SET
                month = excluded.month, from_part_id = excluded.from_part_id,
                to_part_id = excluded.to_part_id, amount_cents = excluded.amount_cents
            """,
            cancellationToken,
            ("$user", connections.UserId), ("$id", move.Id), ("$month", move.Month),
            ("$from", move.FromPartId), ("$to", move.ToPartId), ("$amount", move.AmountCents));
    }

    public async Task DeleteAsync(string id, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        await SqliteCommands.ExecuteAsync(
            lease.Connection,
            "DELETE FROM income_split_moves WHERE user_id = $user AND id = $id",
            cancellationToken,
            ("$user", connections.UserId), ("$id", id));
    }

    private static IncomeSplitMove ToMove(SqliteDataReader reader) =>
        IncomeSplitMove.Restore(
            reader.GetString(0), reader.GetString(1), reader.GetString(2), reader.GetString(3), reader.GetInt64(4));
}
