using Orbit.Api.Domain;
using Orbit.Api.Domain.Goals;
using Shouldly;

namespace Orbit.Api.Tests.Domain;

public class GoalWeekTargetsTests
{
    private static readonly GoalWeekTarget[] DrawingTargets = [new("normal", 3), new("intense", 0), new("light", 2)];

    [Fact]
    public void Create_KeepsTheTargetsInOrder()
    {
        var targets = GoalWeekTargets.Create(DrawingTargets);

        targets.Items.ShouldBe(DrawingTargets);
    }

    [Fact]
    public void Create_WithNoTargetsIsNone()
    {
        GoalWeekTargets.Create([]).ShouldBeSameAs(GoalWeekTargets.None);
    }

    [Fact]
    public void Create_AcceptsZeroForNoGoalThoseWeeks()
    {
        GoalWeekTargets.Create([new("intense", 0)]).Items.Single().Target.ShouldBe(0);
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(Goal.MaxTarget + 1)]
    public void Create_RejectsATargetOutOfRange(int target)
    {
        var exception = Should.Throw<DomainRuleException>(() => GoalWeekTargets.Create([new("normal", target)]));

        exception.Message.ShouldContain(target.ToString(System.Globalization.CultureInfo.InvariantCulture));
    }

    [Fact]
    public void Create_RejectsTwoTargetsForTheSameRoutine()
    {
        var exception = Should.Throw<DomainRuleException>(() =>
            GoalWeekTargets.Create([new("normal", 3), new("normal", 2)]));

        exception.Message.ShouldContain("\"normal\"");
    }

    [Fact]
    public void Create_RejectsAnInvalidRoutineId()
    {
        var exception = Should.Throw<DomainRuleException>(() => GoalWeekTargets.Create([new("no spaces", 1)]));

        exception.Message.ShouldContain("\"no spaces\"");
    }

    [Fact]
    public void Create_RejectsMoreThanTwelveTargets()
    {
        var targets = Enumerable.Range(1, GoalWeekTargets.MaxCount + 1).Select(index => new GoalWeekTarget($"r{index}", 1));

        var exception = Should.Throw<DomainRuleException>(() => GoalWeekTargets.Create(targets));

        exception.Message.ShouldContain("13");
    }

    [Fact]
    public void ToString_AndParse_RoundTrip()
    {
        var targets = GoalWeekTargets.Create(DrawingTargets);

        GoalWeekTargets.Parse(targets.ToString()).ShouldBe(targets);
    }

    [Fact]
    public void Parse_OfEmptyTextIsNone()
    {
        GoalWeekTargets.Parse("").ShouldBeSameAs(GoalWeekTargets.None);
    }

    [Fact]
    public void Equals_ComparesTheTargetsByValue()
    {
        GoalWeekTargets.Create(DrawingTargets).ShouldBe(GoalWeekTargets.Create(DrawingTargets.ToList()));
    }
}

public class GoalWeekTargetRulesTests
{
    private static readonly GoalWeekTargets Targets = GoalWeekTargets.Create([new("normal", 3), new("intense", 0)]);

    [Fact]
    public void Create_KeepsTheTargetsOfAWeeklyFrequencyGoal()
    {
        var goal = Goal.Create(GoalDefinitions.WeeklyStudy() with { WeekTargets = Targets });

        goal.Definition.WeekTargets.ShouldBe(Targets);
    }

    [Fact]
    public void Create_RejectsTargetsOnAMonthlyGoal()
    {
        var definition = GoalDefinitions.WeeklyStudy() with { Period = GoalPeriod.Monthly, WeekTargets = Targets };

        var exception = Should.Throw<DomainRuleException>(() => Goal.Create(definition));

        exception.Message.ShouldContain("Monthly");
    }

    [Fact]
    public void Create_RejectsTargetsOnAnObjective()
    {
        var definition = GoalDefinitions.WeeklyObjective() with { WeekTargets = Targets };

        var exception = Should.Throw<DomainRuleException>(() => Goal.Create(definition));

        exception.Message.ShouldContain("Objective");
    }

    [Fact]
    public void HasSameDefinitionAs_ComparesTheTargets()
    {
        var withTargets = Goal.Create(GoalDefinitions.WeeklyStudy() with { WeekTargets = Targets });

        withTargets.HasSameDefinitionAs(Goal.Create(GoalDefinitions.WeeklyStudy())).ShouldBeFalse();
    }
}
