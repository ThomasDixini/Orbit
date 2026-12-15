using System.Globalization;
using Orbit.Api.Application.Tasks;
using Orbit.Api.Domain.Tasks;
using Microsoft.Data.Sqlite;

namespace Orbit.Api.Infrastructure.Sqlite;

/// <summary>
/// Tasks stored in the <c>tasks</c> table (weekdays kept as "0,2,4", repeat as a lower-case name)
/// and the days they were done in <c>task_completions</c>.
/// </summary>
public sealed class SqliteTaskRepository(SqliteConnectionFactory connections) : ITaskRepository
{
    private const string DateFormat = "yyyy-MM-dd";
    private const char DaySeparator = ',';
    private const string SelectColumns =
        "SELECT id, title, category_id, repeat, days, date, block_id FROM tasks WHERE user_id = $user";

    public async Task<IReadOnlyList<TaskItem>> ListAsync(CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        var connection = lease.Connection;
        return await SqliteCommands.QueryAsync(connection, $"{SelectColumns} ORDER BY rowid", ToTask, cancellationToken,
            ("$user", connections.UserId));
    }

    public async Task<TaskItem?> FindAsync(string id, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        var connection = lease.Connection;
        var rows = await SqliteCommands.QueryAsync(
            connection, $"{SelectColumns} AND id = $id", ToTask, cancellationToken,
            ("$user", connections.UserId), ("$id", id));
        return rows.FirstOrDefault();
    }

    public async Task SaveAsync(TaskItem task, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        var connection = lease.Connection;
        await WriteAsync(connection, connections.UserId, task, cancellationToken);
    }

    public async Task DeleteAsync(string taskId, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        var connection = lease.Connection;
        // Completions go with it through ON DELETE CASCADE.
        await SqliteCommands.ExecuteAsync(
            connection, "DELETE FROM tasks WHERE user_id = $user AND id = $id", cancellationToken,
            ("$user", connections.UserId), ("$id", taskId));
    }

    public async Task<IReadOnlyList<string>> ListCompletedAsync(DateOnly day, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        var connection = lease.Connection;
        return await SqliteCommands.QueryAsync(
            connection, "SELECT task_id FROM task_completions WHERE user_id = $user AND date = $date ORDER BY rowid",
            reader => reader.GetString(0), cancellationToken, ("$user", connections.UserId), ("$date", ToText(day)));
    }

    public async Task SetCompletedAsync(string taskId, DateOnly day, bool isDone, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        var connection = lease.Connection;
        var sql = isDone
            ? "INSERT OR IGNORE INTO task_completions (user_id, task_id, date) VALUES ($user, $taskId, $date)"
            : "DELETE FROM task_completions WHERE user_id = $user AND task_id = $taskId AND date = $date";
        await SqliteCommands.ExecuteAsync(
            connection, sql, cancellationToken,
            ("$user", connections.UserId), ("$taskId", taskId), ("$date", ToText(day)));
    }

    /// <summary>
    /// Upserts a task row, keeping its position in the list.
    /// </summary>
    /// <example><code>await SqliteTaskRepository.WriteAsync(connection, userId, task, ct);</code></example>
    internal static Task WriteAsync(
        SqliteConnection connection, string userId, TaskItem task, CancellationToken cancellationToken)
    {
        return SqliteCommands.ExecuteAsync(
            connection,
            """
            INSERT INTO tasks (user_id, id, title, category_id, repeat, days, date, block_id)
            VALUES ($user, $id, $title, $categoryId, $repeat, $days, $date, $blockId)
            ON CONFLICT (user_id, id) DO UPDATE SET
                title = excluded.title, category_id = excluded.category_id, repeat = excluded.repeat,
                days = excluded.days, date = excluded.date, block_id = excluded.block_id
            """,
            cancellationToken,
            ("$user", userId), ("$id", task.Id), ("$title", task.Title), ("$categoryId", task.CategoryId),
            ("$repeat", task.Repeat.ToString().ToLowerInvariant()), ("$days", string.Join(DaySeparator, task.Days)),
            ("$date", task.Date is { } date ? ToText(date) : null), ("$blockId", task.BlockId));
    }

    private static TaskItem ToTask(SqliteDataReader reader)
    {
        return TaskItem.Restore(
            reader.GetString(0),
            reader.GetString(1),
            reader.IsDBNull(2) ? null : reader.GetString(2),
            Enum.Parse<TaskRepeat>(reader.GetString(3), ignoreCase: true),
            reader.GetString(4).Split(DaySeparator, StringSplitOptions.RemoveEmptyEntries)
                .Select(day => int.Parse(day, CultureInfo.InvariantCulture)),
            reader.IsDBNull(5) ? null : DateOnly.ParseExact(reader.GetString(5), DateFormat, CultureInfo.InvariantCulture),
            reader.IsDBNull(6) ? null : reader.GetString(6));
    }

    private static string ToText(DateOnly day) => day.ToString(DateFormat, CultureInfo.InvariantCulture);
}
