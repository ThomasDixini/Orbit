using Orbit.Api.Application;
using Orbit.Api.Application.Goals;
using Orbit.Api.Domain.Categories;
using Orbit.Api.Domain.Goals;
using Orbit.Api.Tests.Fakes;
using Shouldly;

namespace Orbit.Api.Tests.Application;

public class CreateGoalTests
{
    private readonly InMemoryCategoryRepository _categories = new(Category.Create("study", "Study", "#7DD3FC"));

    [Fact]
    public async Task ExecuteAsync_StoresGoalWithoutProgress()
    {
        var goals = new InMemoryGoalRepository();

        var creation = await new CreateGoal(goals, _categories)
            .ExecuteAsync(GoalDefinitions.WeeklyStudy(), TestDays.Today, CancellationToken.None);

        creation.WasCreated.ShouldBeTrue();
        (await goals.FindAsync("g1", TestDays.Today, CancellationToken.None))!.Done.ShouldBe(0);
    }

    [Fact]
    public async Task ExecuteAsync_RetryWithTheSameTargetsPerKindOfWeekReturnsTheStoredGoal()
    {
        var goals = new InMemoryGoalRepository();
        var createGoal = new CreateGoal(goals, _categories);
        var definition = GoalDefinitions.WeeklyStudy() with
        {
            WeekTargets = GoalWeekTargets.Create([new("normal", 3), new("light", 2)]),
        };
        await createGoal.ExecuteAsync(definition, TestDays.Today, CancellationToken.None);

        var retried = await createGoal.ExecuteAsync(
            definition with { WeekTargets = GoalWeekTargets.Create([new("normal", 3), new("light", 2)]) },
            TestDays.Today, CancellationToken.None);

        retried.WasCreated.ShouldBeFalse();
    }

    [Fact]
    public async Task ExecuteAsync_RetryWithOtherTargetsPerKindOfWeekIsAConflict()
    {
        var createGoal = new CreateGoal(new InMemoryGoalRepository(), _categories);
        await createGoal.ExecuteAsync(GoalDefinitions.WeeklyStudy(), TestDays.Today, CancellationToken.None);
        var changed = GoalDefinitions.WeeklyStudy() with { WeekTargets = GoalWeekTargets.Create([new("normal", 3)]) };

        await Should.ThrowAsync<ConflictException>(() =>
            createGoal.ExecuteAsync(changed, TestDays.Today, CancellationToken.None));
    }

    [Fact]
    public async Task ExecuteAsync_RejectsUnknownCategory()
    {
        var createGoal = new CreateGoal(new InMemoryGoalRepository(), _categories);

        var exception = await Should.ThrowAsync<ResourceNotFoundException>(() =>
            createGoal.ExecuteAsync(GoalDefinitions.WeeklyStudy(categoryId: "unknown"), TestDays.Today, CancellationToken.None));

        exception.Message.ShouldContain("\"unknown\"");
    }

    [Fact]
    public async Task ExecuteAsync_ReturnsStoredGoalOnRetry()
    {
        var goals = new InMemoryGoalRepository(Goal.Restore(GoalDefinitions.WeeklyStudy(), done: 2));

        var creation = await new CreateGoal(goals, _categories)
            .ExecuteAsync(GoalDefinitions.WeeklyStudy(), TestDays.Today, CancellationToken.None);

        creation.WasCreated.ShouldBeFalse();
        creation.Record.Done.ShouldBe(2);
        goals.AddCount.ShouldBe(0);
    }

    [Fact]
    public async Task ExecuteAsync_RejectsARetryWithAnotherDefinition()
    {
        var goals = new InMemoryGoalRepository(Goal.Create(GoalDefinitions.WeeklyStudy()));

        await Should.ThrowAsync<ConflictException>(() => new CreateGoal(goals, _categories).ExecuteAsync(
            GoalDefinitions.WeeklyStudy() with { Target = 3 }, TestDays.Today, CancellationToken.None));

        (await goals.FindAsync("g1", TestDays.Today, CancellationToken.None))!.Definition.Target.ShouldBe(5);
    }
}
