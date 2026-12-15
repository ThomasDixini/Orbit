using Orbit.Api.Infrastructure.Sqlite;
using Shouldly;

namespace Orbit.Api.Tests.Infrastructure;

/// <summary>A tasks table from before tasks could belong to a routine block gains the column on start.</summary>
public sealed class SqliteTaskBlockMigrationTests : IDisposable
{
    private readonly TemporarySqliteDatabase _database = new();
    private readonly SqliteConnectionFactory _connections;

    public SqliteTaskBlockMigrationTests()
    {
        _connections = new SqliteConnectionFactory(_database.ConnectionString, new MovableCurrentUser());
    }

    public void Dispose() => _database.Dispose();

    [Fact]
    public async Task TasksWithoutABlockColumn_GainItAndKeepTheirRowsWithoutABlock()
    {
        await MigrateAsync();
        await RunAsync("""
            ALTER TABLE tasks DROP COLUMN block_id;
            INSERT INTO users (id, email, name, password_hash) VALUES ('u1', 'u1@example.com', 'U1', '');
            INSERT INTO tasks (user_id, id, title, repeat, days) VALUES ('u1', 't1', 'Read', 'daily', '');
            """);

        await MigrateAsync();

        (await CountAsync("SELECT COUNT(*) FROM tasks WHERE id = 't1' AND block_id IS NULL")).ShouldBe(1);
    }

    private async Task MigrateAsync()
    {
        await using var connection = await _connections.OpenAsync(CancellationToken.None);
        await SqliteSchema.EnsureCreatedAsync(connection, CancellationToken.None);
    }

    private async Task RunAsync(string sql)
    {
        await using var connection = await _connections.OpenAsync(CancellationToken.None);
        await SqliteCommands.ExecuteAsync(connection, sql, CancellationToken.None);
    }

    private async Task<long> CountAsync(string sql)
    {
        await using var connection = await _connections.OpenAsync(CancellationToken.None);
        return (await SqliteCommands.QueryAsync(connection, sql, reader => reader.GetInt64(0), CancellationToken.None))[0];
    }
}
