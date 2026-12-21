using Orbit.Api.Domain.Routines;
using Orbit.Api.Infrastructure.Sqlite;
using Shouldly;

namespace Orbit.Api.Tests.Infrastructure;

/// <summary>The weekdays a block runs on, stored with it, and blocks from before they existed.</summary>
public sealed class SqliteBlockDaysTests : IAsyncLifetime, IDisposable
{
    private readonly TemporarySqliteDatabase _database = new();
    private readonly SqliteConnectionFactory _connections;
    private readonly SqliteRoutineRepository _routines;

    public SqliteBlockDaysTests()
    {
        _connections = TestUsers.FactoryFor(_database);
        _routines = new SqliteRoutineRepository(_connections);
    }

    public Task InitializeAsync() => TestUsers.CreateSchemaAsync(_connections, TestUsers.DefaultId);

    public Task DisposeAsync() => Task.CompletedTask;

    public void Dispose() => _database.Dispose();

    [Fact]
    public async Task BlocksTableWithoutTheColumn_GainsItAndKeepsItsBlocksOnEveryDay()
    {
        await _routines.SaveAsync(
            Routine.Create("normal", "Normal", [0, 1, 2, 3, 4], "07:00", "23:00",
                [RoutineBlock.Create("drawing", "Drawing", "22:00", "23:00", null)]),
            CancellationToken.None);
        await using (var connection = await _connections.OpenAsync(CancellationToken.None))
        {
            await SqliteCommands.ExecuteAsync(
                connection, "ALTER TABLE routine_blocks DROP COLUMN days", CancellationToken.None);
            await SqliteSchema.EnsureCreatedAsync(connection, CancellationToken.None);
        }

        var stored = await _routines.FindAsync("normal", CancellationToken.None);

        stored!.Blocks.Single().Days.ShouldBeEmpty();
    }
}
