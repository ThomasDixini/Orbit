using Orbit.Api.Application;
using Orbit.Api.Application.Routines;
using Orbit.Api.Domain;
using Orbit.Api.Tests.Fakes;
using Shouldly;

namespace Orbit.Api.Tests.Application;

public class BlockAdvanceTests
{
    private static readonly DateOnly Today = new(2026, 10, 27);
    private readonly InMemoryBlockAdvanceRepository _advances = new();
    private readonly InMemoryRoutineRepository _routines = new(Routines.Weekdays());

    private AdvanceBlock Advance() => new(_advances, _routines);

    private Task<IReadOnlyList<Orbit.Api.Domain.Routines.BlockAdvance>> ListAsync(DateOnly date) =>
        new ListBlockAdvances(_advances).ExecuteAsync(date, CancellationToken.None);

    [Fact]
    public async Task Advance_StoresTheEarlierStartForThatDayOnlyAndReplacesIt()
    {
        await Advance().ExecuteAsync("weekdays", "work", Today, 15, CancellationToken.None);

        await Advance().ExecuteAsync("weekdays", "work", Today, 30, CancellationToken.None);

        (await ListAsync(Today)).Single().Minutes.ShouldBe(30);
        (await ListAsync(Today.AddDays(1))).ShouldBeEmpty();
    }

    [Theory]
    [InlineData("missing", "work")]
    [InlineData("weekdays", "missing")]
    public async Task Advance_RejectsAnUnknownRoutineOrBlock(string routineId, string blockId)
    {
        var exception = await Should.ThrowAsync<ResourceNotFoundException>(() =>
            Advance().ExecuteAsync(routineId, blockId, Today, 30, CancellationToken.None));

        exception.Message.ShouldContain("\"missing\"");
    }

    [Theory]
    [InlineData(0)]
    [InlineData(241)]
    public async Task Advance_RejectsMinutesOutOfRange(int minutes)
    {
        var exception = await Should.ThrowAsync<DomainRuleException>(() =>
            Advance().ExecuteAsync("weekdays", "work", Today, minutes, CancellationToken.None));

        exception.Message.ShouldContain($"received {minutes}");
    }

    [Fact]
    public async Task Remove_DropsTheAdvanceAndIgnoresOneAlreadyGone()
    {
        await Advance().ExecuteAsync("weekdays", "work", Today, 30, CancellationToken.None);
        var remove = new RemoveBlockAdvance(_advances);

        await remove.ExecuteAsync("weekdays", "work", Today, CancellationToken.None);
        await remove.ExecuteAsync("weekdays", "work", Today, CancellationToken.None);

        (await ListAsync(Today)).ShouldBeEmpty();
    }
}
