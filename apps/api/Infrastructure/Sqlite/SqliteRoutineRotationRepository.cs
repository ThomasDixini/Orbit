using System.Globalization;
using Orbit.Api.Application.Routines;
using Orbit.Api.Domain.Routines;
using Microsoft.Data.Sqlite;

namespace Orbit.Api.Infrastructure.Sqlite;

/// <summary>
/// The routine rotation stored in <c>routine_rotation</c> (its start, one row) and its steps in
/// <c>routine_rotation_steps</c>, ordered by <c>position</c>. A step's first routine stays in
/// <c>routine_rotation_steps.routine_id</c>, so databases and backups from before steps could hold
/// several routines still read; the others go to <c>routine_rotation_step_routines</c>, ordered by
/// <c>slot</c>. Deleting a routine takes it out of every step through ON DELETE CASCADE, after
/// <see cref="ReleaseRoutineAsync"/> moved a step's next routine into the first place it held.
/// </summary>
public sealed class SqliteRoutineRotationRepository(SqliteConnectionFactory connections) : IRoutineRotationRepository
{
    private const string DateFormat = "yyyy-MM-dd";

    public async Task<RoutineRotation> GetAsync(CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        var starts = await SqliteCommands.QueryAsync(
            lease.Connection, "SELECT starts_on FROM routine_rotation WHERE user_id = $user",
            reader => ParseDate(reader.GetString(0)), cancellationToken, ("$user", connections.UserId));
        if (starts.Count == 0) return RoutineRotation.Empty;
        var steps = await ReadStepsAsync(lease.Connection, connections.UserId, cancellationToken);
        return RoutineRotation.Restore(starts[0], steps);
    }

    public async Task ReplaceAsync(RoutineRotation rotation, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        await lease.RunInTransactionAsync(() => WriteAsync(lease.Connection, connections.UserId, rotation, cancellationToken), cancellationToken);
    }

    /// <summary>
    /// Before a routine is deleted: in every step it leads, the step's next routine takes its place, so
    /// the cascade then drops only the routine and not the whole step. A step it alone follows still goes.
    /// Runs inside the caller's transaction.
    /// </summary>
    /// <example><code>await SqliteRoutineRotationRepository.ReleaseRoutineAsync(connection, userId, "normal", ct);</code></example>
    internal static async Task ReleaseRoutineAsync(
        SqliteConnection connection, string userId, string routineId, CancellationToken cancellationToken)
    {
        await SqliteCommands.ExecuteAsync(connection, PromoteNextRoutineStatement, cancellationToken,
            ("$user", userId), ("$routine", routineId));
        await SqliteCommands.ExecuteAsync(connection, DropPromotedRoutinesStatement, cancellationToken,
            ("$user", userId));
    }

    private static async Task<IReadOnlyList<RotationStep>> ReadStepsAsync(
        SqliteConnection connection, string userId, CancellationToken cancellationToken)
    {
        var others = await SqliteCommands.QueryAsync(
            connection,
            "SELECT position, routine_id FROM routine_rotation_step_routines WHERE user_id = $user ORDER BY position, slot",
            reader => (Position: reader.GetInt32(0), RoutineId: reader.GetString(1)),
            cancellationToken,
            ("$user", userId));
        var othersByPosition = others.ToLookup(other => other.Position, other => other.RoutineId);
        return await SqliteCommands.QueryAsync(
            connection,
            "SELECT position, routine_id, weeks FROM routine_rotation_steps WHERE user_id = $user ORDER BY position",
            reader => RotationStep.Restore(
                [reader.GetString(1), .. othersByPosition[reader.GetInt32(0)]], reader.GetInt32(2)),
            cancellationToken,
            ("$user", userId));
    }

    private static async Task WriteAsync(
        SqliteConnection connection, string userId, RoutineRotation rotation, CancellationToken cancellationToken)
    {
        await SqliteCommands.ExecuteAsync(connection, "DELETE FROM routine_rotation_step_routines WHERE user_id = $user",
            cancellationToken, ("$user", userId));
        await SqliteCommands.ExecuteAsync(connection, "DELETE FROM routine_rotation_steps WHERE user_id = $user", cancellationToken,
            ("$user", userId));
        await SqliteCommands.ExecuteAsync(
            connection,
            """
            INSERT INTO routine_rotation (user_id, starts_on) VALUES ($user, $startsOn)
            ON CONFLICT (user_id) DO UPDATE SET starts_on = excluded.starts_on
            """,
            cancellationToken,
            ("$user", userId), ("$startsOn", rotation.StartsOn.ToString(DateFormat, CultureInfo.InvariantCulture)));
        for (var position = 0; position < rotation.Steps.Count; position++)
        {
            await WriteStepAsync(connection, userId, position, rotation.Steps[position], cancellationToken);
        }
    }

    private static async Task WriteStepAsync(
        SqliteConnection connection, string userId, int position, RotationStep step, CancellationToken cancellationToken)
    {
        await SqliteCommands.ExecuteAsync(
            connection,
            "INSERT INTO routine_rotation_steps (user_id, position, routine_id, weeks) " +
            "VALUES ($user, $position, $routineId, $weeks)",
            cancellationToken,
            ("$user", userId), ("$position", position), ("$routineId", step.RoutineIds[0]), ("$weeks", step.Weeks));
        for (var slot = 1; slot < step.RoutineIds.Count; slot++)
        {
            await SqliteCommands.ExecuteAsync(
                connection,
                "INSERT INTO routine_rotation_step_routines (user_id, position, slot, routine_id) " +
                "VALUES ($user, $position, $slot, $routineId)",
                cancellationToken,
                ("$user", userId), ("$position", position), ("$slot", slot), ("$routineId", step.RoutineIds[slot]));
        }
    }

    private static DateOnly ParseDate(string stored) =>
        DateOnly.ParseExact(stored, DateFormat, CultureInfo.InvariantCulture);

    private const string PromoteNextRoutineStatement = """
        UPDATE routine_rotation_steps SET routine_id = (
            SELECT other.routine_id FROM routine_rotation_step_routines other
            WHERE other.user_id = routine_rotation_steps.user_id AND other.position = routine_rotation_steps.position
            ORDER BY other.slot LIMIT 1)
        WHERE user_id = $user AND routine_id = $routine AND EXISTS (
            SELECT 1 FROM routine_rotation_step_routines other
            WHERE other.user_id = routine_rotation_steps.user_id AND other.position = routine_rotation_steps.position)
        """;

    // The routine just moved into the first place is still listed among the step's others.
    private const string DropPromotedRoutinesStatement = """
        DELETE FROM routine_rotation_step_routines
        WHERE user_id = $user AND EXISTS (
            SELECT 1 FROM routine_rotation_steps step
            WHERE step.user_id = routine_rotation_step_routines.user_id
                AND step.position = routine_rotation_step_routines.position
                AND step.routine_id = routine_rotation_step_routines.routine_id)
        """;
}
