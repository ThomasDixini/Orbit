using Orbit.Api.Domain.Routines;
using Orbit.Api.Infrastructure.Sqlite;
using Shouldly;

namespace Orbit.Api.Tests.Infrastructure;

public sealed class SqliteBlockExtensionRepositoryTests : IAsyncLifetime, IDisposable
{
    private static readonly DateOnly Today = new(2026, 10, 27);
    private readonly TemporarySqliteDatabase _database = new();
    private readonly SqliteConnectionFactory _connections;
    private readonly SqliteBlockExtensionRepository _extensions;

    public SqliteBlockExtensionRepositoryTests()
    {
        _connections = TestUsers.FactoryFor(_database);
        _extensions = new SqliteBlockExtensionRepository(_connections);
    }

    public Task InitializeAsync() =>
        TestUsers.CreateSchemaAsync(_connections, TestUsers.DefaultId, TestUsers.OtherId);

    public Task DisposeAsync() => Task.CompletedTask;

    public void Dispose() => _database.Dispose();

    private Task SaveAsync(string blockId, int minutes) =>
        _extensions.SaveAsync(
            BlockExtension.Create("weekdays", blockId, Today, minutes), CancellationToken.None);

    [Fact]
    public async Task Save_RoundTripsAndReplacesPerBlock()
    {
        await SaveAsync("work", 15);
        await SaveAsync("csharp", 45);
        await SaveAsync("work", 30);

        var extensions = await _extensions.ListAsync(Today, CancellationToken.None);

        extensions.Select(item => (item.BlockId, item.Minutes)).ShouldBe([("work", 30), ("csharp", 45)]);
        (await _extensions.ListAsync(Today.AddDays(1), CancellationToken.None)).ShouldBeEmpty();
    }

    [Fact]
    public async Task Delete_RemovesOnlyThatBlock()
    {
        await SaveAsync("work", 15);
        await SaveAsync("csharp", 45);

        await _extensions.DeleteAsync("weekdays", "work", Today, CancellationToken.None);

        (await _extensions.ListAsync(Today, CancellationToken.None)).Single().BlockId.ShouldBe("csharp");
    }
}
