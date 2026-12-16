using Orbit.Api.Application;
using Orbit.Api.Application.Goals;
using Orbit.Api.Domain;
using Orbit.Api.Domain.Goals;
using Orbit.Api.Tests.Fakes;
using Shouldly;

namespace Orbit.Api.Tests.Application;

public class UpdateAndDeleteGoalTests
{
    private readonly InMemoryGoalRepository _goals = new(Goal.Restore(GoalDefinitions.WeeklyStudy(), done: 3));

    private Task<Goal> Update(Func<UpdateGoalCommand, UpdateGoalCommand>? change = null)
    {
        var command = new UpdateGoalCommand(
            "g1", "Study C# 4x a week", GoalPeriod.Weekly, 4, null, null, TestDays.Today);
        return new UpdateGoal(_goals).ExecuteAsync(change?.Invoke(command) ?? command, CancellationToken.None);
    }

    [Fact]
    public async Task Update_ChangesTheDefinitionAndKeepsTheProgress()
    {
        var goal = await Update();

        (goal.Definition.Title, goal.Definition.Target, goal.Done).ShouldBe(("Study C# 4x a week", 4, 3));
    }

    [Fact]
    public async Task Update_StoresTargetsPerKindOfWeek()
    {
        var targets = GoalWeekTargets.Create([new("normal", 3), new("intense", 0)]);

        var goal = await Update(command => command with { WeekTargets = targets });

        goal.Definition.WeekTargets.ShouldBe(targets);
    }

    [Fact]
    public async Task Update_WithoutTargetsPerKindOfWeekClearsThem()
    {
        await Update(command => command with { WeekTargets = GoalWeekTargets.Create([new("normal", 3)]) });

        var goal = await Update();

        goal.Definition.WeekTargets.IsEmpty.ShouldBeTrue();
    }

    [Fact]
    public async Task Update_KeepsTheTypeAndCategory()
    {
        var goal = await Update();

        (goal.Definition.Type, goal.CategoryId).ShouldBe((GoalType.Frequency, "study"));
    }

    [Fact]
    public async Task Update_LoweringTheTargetBelowTheProgressKeepsEveryRepetition()
    {
        var goal = await Update(command => command with { Target = 2 });

        goal.Done.ShouldBe(3);
    }

    [Fact]
    public async Task Update_KeepsTheProgressEntries()
    {
        await _goals.RecordAsync(new("auto", "g1", TestDays.Today, 1, GoalSource.Block, "weekdays/csharp"), CancellationToken.None);

        await Update();

        _goals.Events.Count.ShouldBe(2);
    }

    [Fact]
    public async Task Update_RejectsABrokenRuleAndChangesNothing()
    {
        await Should.ThrowAsync<DomainRuleException>(() => Update(command => command with { Target = 0 }));

        (await _goals.FindAsync("g1", TestDays.Today, CancellationToken.None))!.Definition.Target.ShouldBe(5);
    }

    [Fact]
    public async Task Update_RejectsUnknownGoal()
    {
        await Should.ThrowAsync<ResourceNotFoundException>(() => Update(command => command with { Id = "missing" }));
    }

    [Fact]
    public async Task Delete_StopsListingTheGoalButKeepsItsProgressAndIgnoresOneAlreadyGone()
    {
        var delete = new DeleteGoal(_goals);

        await delete.ExecuteAsync("g1", TestDays.Today, CancellationToken.None);
        await delete.ExecuteAsync("g1", TestDays.Today, CancellationToken.None);

        (await _goals.ListAsync(TestDays.Today, CancellationToken.None)).ShouldBeEmpty();
        (await _goals.ListExistingOnAsync(TestDays.Today.AddDays(-1), CancellationToken.None)).ShouldHaveSingleItem();
        _goals.Events.ShouldNotBeEmpty();
    }

    [Fact]
    public async Task Delete_RejectsAMalformedId()
    {
        var exception = await Should.ThrowAsync<DomainRuleException>(() =>
            new DeleteGoal(_goals).ExecuteAsync("has spaces", TestDays.Today, CancellationToken.None));

        exception.Message.ShouldContain("\"has spaces\"");
    }
}
