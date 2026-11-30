using Orbit.Api.Application;
using Orbit.Api.Application.Routines;
using Orbit.Api.Domain;
using Orbit.Api.Tests.Fakes;
using Shouldly;

namespace Orbit.Api.Tests.Application;

public class BlockExtensionTests
{
    private static readonly DateOnly Today = new(2026, 10, 27);
    private readonly InMemoryBlockExtensionRepository _extensions = new();
    private readonly InMemoryRoutineRepository _routines = new(Routines.Weekdays());

    private ExtendBlock Extend() => new(_extensions, _routines);

    private Task<IReadOnlyList<Orbit.Api.Domain.Routines.BlockExtension>> ListAsync(DateOnly date) =>
        new ListBlockExtensions(_extensions).ExecuteAsync(date, CancellationToken.None);

    [Fact]
    public async Task Extend_StoresTheExtraTimeForThatDayOnlyAndReplacesIt()
    {
        await Extend().ExecuteAsync("weekdays", "work", Today, 15, CancellationToken.None);

        await Extend().ExecuteAsync("weekdays", "work", Today, 30, CancellationToken.None);

        (await ListAsync(Today)).Single().Minutes.ShouldBe(30);
        (await ListAsync(Today.AddDays(1))).ShouldBeEmpty();
    }

    [Theory]
    [InlineData("missing", "work")]
    [InlineData("weekdays", "missing")]
    public async Task Extend_RejectsAnUnknownRoutineOrBlock(string routineId, string blockId)
    {
        var exception = await Should.ThrowAsync<ResourceNotFoundException>(() =>
            Extend().ExecuteAsync(routineId, blockId, Today, 30, CancellationToken.None));

        exception.Message.ShouldContain("\"missing\"");
    }

    [Theory]
    [InlineData(0)]
    [InlineData(241)]
    public async Task Extend_RejectsMinutesOutOfRange(int minutes)
    {
        var exception = await Should.ThrowAsync<DomainRuleException>(() =>
            Extend().ExecuteAsync("weekdays", "work", Today, minutes, CancellationToken.None));

        exception.Message.ShouldContain($"received {minutes}");
    }

    [Fact]
    public async Task Remove_DropsTheExtensionAndIgnoresOneAlreadyGone()
    {
        await Extend().ExecuteAsync("weekdays", "work", Today, 30, CancellationToken.None);
        var remove = new RemoveBlockExtension(_extensions);

        await remove.ExecuteAsync("weekdays", "work", Today, CancellationToken.None);
        await remove.ExecuteAsync("weekdays", "work", Today, CancellationToken.None);

        (await ListAsync(Today)).ShouldBeEmpty();
    }
}
