using Orbit.Api.Domain;
using Orbit.Api.Domain.Tasks;
using Shouldly;

namespace Orbit.Api.Tests.Domain;

public class TaskItemTests
{
    private static readonly DateOnly Today = new(2026, 10, 27);

    [Fact]
    public void Create_KeepsADateOnlyForAOneOffTask()
    {
        var task = TaskItem.Create("t1", "Call the bank", null, TaskRepeat.Once, [1, 2], Today);

        (task.Date, task.Days.Count).ShouldBe((Today, 0));
    }

    [Fact]
    public void Create_RequiresADateForAOneOffTask()
    {
        var exception = Should.Throw<DomainRuleException>(() =>
            TaskItem.Create("t1", "Call the bank", null, TaskRepeat.Once, [], null));

        exception.Message.ShouldContain("YYYY-MM-DD");
    }

    [Theory]
    [InlineData(TaskRepeat.Monthly)]
    [InlineData(TaskRepeat.Yearly)]
    public void Create_KeepsTheStartDateOfAMonthlyOrYearlyTask(TaskRepeat repeat)
    {
        var task = TaskItem.Create("t1", "Pay rent", null, repeat, [2], Today);

        (task.Repeat, task.Date, task.Days.Count).ShouldBe((repeat, Today, 0));
    }

    [Theory]
    [InlineData(TaskRepeat.Monthly, "monthly")]
    [InlineData(TaskRepeat.Yearly, "yearly")]
    public void Create_RequiresADateForAMonthlyOrYearlyTask(TaskRepeat repeat, string shown)
    {
        var exception = Should.Throw<DomainRuleException>(() =>
            TaskItem.Create("t1", "Pay rent", null, repeat, [], null));

        exception.Message.ShouldContain(shown);
    }

    [Fact]
    public void Create_DropsDaysAndDateFromADailyTask()
    {
        var task = TaskItem.Create("t1", "Read", null, TaskRepeat.Daily, [3], Today);

        (task.Date, task.Days.Count).ShouldBe((null, 0));
    }

    [Fact]
    public void Create_SortsTheWeekdaysOfAWeeklyTask()
    {
        var task = TaskItem.Create("t1", "Gym", null, TaskRepeat.Weekly, [4, 0, 4, 2], null);

        task.Days.ShouldBe([0, 2, 4]);
    }

    [Theory]
    [InlineData(new int[0], "[]")]
    [InlineData(new[] { 0, 7 }, "[0, 7]")]
    public void Create_RejectsAWeeklyTaskWithoutValidDays(int[] days, string shown)
    {
        var exception = Should.Throw<DomainRuleException>(() =>
            TaskItem.Create("t1", "Gym", null, TaskRepeat.Weekly, days, null));

        exception.Message.ShouldContain(shown);
    }

    [Fact]
    public void Create_KeepsTheBlockTheTaskBelongsTo()
    {
        TaskItem.Create("t1", "Drink water", "diet", TaskRepeat.Daily, [], null, "breakfast").BlockId.ShouldBe("breakfast");
    }

    [Fact]
    public void Create_LeavesATaskWithoutABlock()
    {
        TaskItem.Create("t1", "Read", null, TaskRepeat.Daily, [], null).BlockId.ShouldBeNull();
    }

    [Fact]
    public void Create_RejectsABlankBlockId()
    {
        Should.Throw<DomainRuleException>(() =>
            TaskItem.Create("t1", "Read", null, TaskRepeat.Daily, [], null, " "));
    }

    [Fact]
    public void Create_TrimsTheTitle()
    {
        TaskItem.Create("t1", "  Read ", null, TaskRepeat.Daily, [], null).Title.ShouldBe("Read");
    }

    [Fact]
    public void Create_RejectsABlankTitle()
    {
        Should.Throw<DomainRuleException>(() => TaskItem.Create("t1", "  ", null, TaskRepeat.Daily, [], null));
    }
}
