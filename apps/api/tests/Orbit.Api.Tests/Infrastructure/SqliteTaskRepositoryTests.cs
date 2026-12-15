using Orbit.Api.Domain.Categories;
using Orbit.Api.Domain.Tasks;
using Orbit.Api.Infrastructure.Sqlite;
using Shouldly;

namespace Orbit.Api.Tests.Infrastructure;

public sealed class SqliteTaskRepositoryTests : IAsyncLifetime, IDisposable
{
    private static readonly DateOnly Today = new(2026, 10, 27);
    private readonly TemporarySqliteDatabase _database = new();
    private readonly SqliteConnectionFactory _connections;
    private readonly SqliteTaskRepository _tasks;

    public SqliteTaskRepositoryTests()
    {
        _connections = TestUsers.FactoryFor(_database);
        _tasks = new SqliteTaskRepository(_connections);
    }

    public async Task InitializeAsync()
    {
        await TestUsers.CreateSchemaAsync(_connections, TestUsers.DefaultId, TestUsers.OtherId);
        await new SqliteCategoryRepository(_connections)
            .AddAsync(Category.Create("study", "Study", "#7DD3FC"), CancellationToken.None);
    }

    public Task DisposeAsync() => Task.CompletedTask;

    public void Dispose() => _database.Dispose();

    [Fact]
    public async Task Save_RoundTripsEveryKindOfRepeat()
    {
        await _tasks.SaveAsync(TaskItem.Create("once", "Call", null, TaskRepeat.Once, [], Today), CancellationToken.None);
        await _tasks.SaveAsync(TaskItem.Create("weekly", "Gym", "study", TaskRepeat.Weekly, [0, 2], null), CancellationToken.None);
        await _tasks.SaveAsync(TaskItem.Create("monthly", "Rent", null, TaskRepeat.Monthly, [], Today), CancellationToken.None);
        await _tasks.SaveAsync(TaskItem.Create("yearly", "Taxes", null, TaskRepeat.Yearly, [], Today), CancellationToken.None);

        var tasks = await _tasks.ListAsync(CancellationToken.None);

        tasks.Select(task => (task.Id, task.Repeat, task.Date, string.Join(",", task.Days), task.CategoryId))
            .ShouldBe([
                ("once", TaskRepeat.Once, Today, "", null),
                ("weekly", TaskRepeat.Weekly, null, "0,2", "study"),
                ("monthly", TaskRepeat.Monthly, Today, "", null),
                ("yearly", TaskRepeat.Yearly, Today, "", null),
            ]);
    }

    [Fact]
    public async Task Save_RoundTripsTheBlockOfATask()
    {
        await _tasks.SaveAsync(
            TaskItem.Create("t1", "Drink water", "study", TaskRepeat.Daily, [], null, "breakfast"), CancellationToken.None);
        await _tasks.SaveAsync(TaskItem.Create("t2", "Read", null, TaskRepeat.Daily, [], null), CancellationToken.None);

        var tasks = await _tasks.ListAsync(CancellationToken.None);

        tasks.Select(task => task.BlockId).ShouldBe(["breakfast", null]);
    }

    [Fact]
    public async Task Save_ReplacesTheStoredTask()
    {
        await _tasks.SaveAsync(TaskItem.Create("t1", "Read", null, TaskRepeat.Daily, [], null), CancellationToken.None);

        await _tasks.SaveAsync(TaskItem.Create("t1", "Read more", null, TaskRepeat.Daily, [], null), CancellationToken.None);

        (await _tasks.FindAsync("t1", CancellationToken.None))!.Title.ShouldBe("Read more");
    }

    [Fact]
    public async Task Completions_MarkingTheSameDayTwiceCountsOnce()
    {
        await SaveAndMarkReadAsync();

        await _tasks.SetCompletedAsync("t1", Today, isDone: true, CancellationToken.None);

        (await _tasks.ListCompletedAsync(Today, CancellationToken.None)).ShouldBe(["t1"]);
    }

    [Fact]
    public async Task Completions_AreKeptPerDay()
    {
        await SaveAndMarkReadAsync();

        (await _tasks.ListCompletedAsync(Today.AddDays(1), CancellationToken.None)).ShouldBeEmpty();
    }

    [Fact]
    public async Task Completions_GoWithTheirTask()
    {
        await SaveAndMarkReadAsync();

        await _tasks.DeleteAsync("t1", CancellationToken.None);

        (await _tasks.ListCompletedAsync(Today, CancellationToken.None)).ShouldBeEmpty();
    }

    private async Task SaveAndMarkReadAsync()
    {
        await _tasks.SaveAsync(TaskItem.Create("t1", "Read", null, TaskRepeat.Daily, [], null), CancellationToken.None);
        await _tasks.SetCompletedAsync("t1", Today, isDone: true, CancellationToken.None);
    }

    [Fact]
    public async Task SampleSeed_InsertsTasksOnlyIntoAnEmptyTable()
    {
        await using var connection = await _connections.OpenAsync(CancellationToken.None);
        await SampleCategorySeed.ApplyAsync(connection, TestUsers.DefaultId, CancellationToken.None);
        await SampleTaskSeed.ApplyAsync(connection, TestUsers.DefaultId, CancellationToken.None);
        await _tasks.DeleteAsync("t1", CancellationToken.None);

        await SampleTaskSeed.ApplyAsync(connection, TestUsers.DefaultId, CancellationToken.None);

        (await _tasks.ListAsync(CancellationToken.None)).Count.ShouldBe(4);
    }
}
