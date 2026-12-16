using Orbit.Api.Domain.Categories;
using Orbit.Api.Domain.Goals;
using Orbit.Api.Infrastructure.Sqlite;
using Shouldly;

namespace Orbit.Api.Tests.Infrastructure;

/// <summary>Targets per kind of week stored with their goal, and goals from before they existed.</summary>
public sealed class SqliteGoalWeekTargetsTests : IAsyncLifetime, IDisposable
{
    private static readonly DateOnly Day = new(2026, 10, 28);
    private static readonly GoalWeekTargets DrawingTargets =
        GoalWeekTargets.Create([new("normal", 3), new("intense", 0), new("light", 2)]);

    private readonly TemporarySqliteDatabase _database = new();
    private readonly SqliteConnectionFactory _connections;
    private readonly SqliteGoalRepository _goals;

    public SqliteGoalWeekTargetsTests()
    {
        _connections = TestUsers.FactoryFor(_database);
        _goals = new SqliteGoalRepository(_connections);
    }

    public async Task InitializeAsync()
    {
        await TestUsers.CreateSchemaAsync(_connections, TestUsers.DefaultId);
        await new SqliteCategoryRepository(_connections)
            .AddAsync(Category.Create("study", "Study", "#7DD3FC"), CancellationToken.None);
    }

    public Task DisposeAsync() => Task.CompletedTask;

    public void Dispose() => _database.Dispose();

    [Fact]
    public async Task Add_RoundTripsTheTargetsInOrder()
    {
        await _goals.AddAsync(Goal.Create(GoalDefinitions.WeeklyStudy() with { WeekTargets = DrawingTargets }), CancellationToken.None);

        var stored = await _goals.FindAsync("g1", Day, CancellationToken.None);

        stored!.Definition.WeekTargets.ShouldBe(DrawingTargets);
    }

    [Fact]
    public async Task Add_WithoutTargetsReadsBackNone()
    {
        await _goals.AddAsync(Goal.Create(GoalDefinitions.WeeklyStudy()), CancellationToken.None);

        var stored = await _goals.ListAsync(Day, CancellationToken.None);

        stored.Single().Definition.WeekTargets.ShouldBeSameAs(GoalWeekTargets.None);
    }

    [Fact]
    public async Task Update_ReplacesTheTargets()
    {
        await _goals.AddAsync(Goal.Create(GoalDefinitions.WeeklyStudy() with { WeekTargets = DrawingTargets }), CancellationToken.None);
        var light = GoalWeekTargets.Create([new("light", 1)]);

        await _goals.UpdateAsync(GoalDefinitions.WeeklyStudy() with { WeekTargets = light }, CancellationToken.None);

        (await _goals.FindAsync("g1", Day, CancellationToken.None))!.Definition.WeekTargets.ShouldBe(light);
    }

    [Fact]
    public async Task GoalsTableWithoutTheColumn_GainsItAndKeepsItsGoalsWithoutTargets()
    {
        await _goals.AddAsync(Goal.Create(GoalDefinitions.WeeklyStudy()), CancellationToken.None);
        await RunAsync("ALTER TABLE goals DROP COLUMN week_targets");

        await using (var connection = await _connections.OpenAsync(CancellationToken.None))
        {
            await SqliteSchema.EnsureCreatedAsync(connection, CancellationToken.None);
        }

        (await _goals.FindAsync("g1", Day, CancellationToken.None))!.Definition.WeekTargets.IsEmpty.ShouldBeTrue();
    }

    private async Task RunAsync(string sql)
    {
        await using var connection = await _connections.OpenAsync(CancellationToken.None);
        await SqliteCommands.ExecuteAsync(connection, sql, CancellationToken.None);
    }
}
