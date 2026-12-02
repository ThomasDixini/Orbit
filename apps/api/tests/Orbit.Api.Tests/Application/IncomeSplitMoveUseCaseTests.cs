using Orbit.Api.Application;
using Orbit.Api.Application.Finances;
using Orbit.Api.Domain;
using Orbit.Api.Domain.Finances;
using Orbit.Api.Tests.Fakes;
using Shouldly;

namespace Orbit.Api.Tests.Application;

public class IncomeSplitMoveUseCaseTests
{
    private readonly InMemoryIncomeSplitMoveRepository _moves = new();
    private readonly InMemoryIncomeSplitRepository _plans = new();

    private SaveIncomeSplitMove Save => new(_moves, _plans);
    private ListIncomeSplitMoves List => new(_moves);

    public IncomeSplitMoveUseCaseTests()
    {
        var parts = new[]
        {
            IncomeSplitPart.Create("fun", "Leisure", 10, 0, []),
            IncomeSplitPart.Create("invest", "Investments", 20, 1, []),
        };
        _plans.ReplaceAsync(IncomeSplit.Create(950000, parts), CancellationToken.None).GetAwaiter().GetResult();
    }

    private static SaveIncomeSplitMoveCommand Move(string id = "m1", string to = "invest", long cents = 20000) =>
        new(id, "2026-11", "fun", to, cents);

    [Fact]
    public async Task Save_StoresTheMoveAndListsItInItsMonth()
    {
        await Save.ExecuteAsync(Move(), CancellationToken.None);

        var november = await List.ExecuteAsync("2026-11", CancellationToken.None);
        var december = await List.ExecuteAsync("2026-12", CancellationToken.None);

        november.Select(move => (move.Id, move.AmountCents)).ShouldBe([("m1", 20000L)]);
        december.ShouldBeEmpty();
    }

    [Fact]
    public async Task Save_TheSameMoveTwiceLeavesOne()
    {
        await Save.ExecuteAsync(Move(cents: 20000), CancellationToken.None);
        await Save.ExecuteAsync(Move(cents: 30000), CancellationToken.None);

        var november = await List.ExecuteAsync("2026-11", CancellationToken.None);

        november.Select(move => move.AmountCents).ShouldBe([30000L]);
    }

    [Fact]
    public async Task Save_RefusesAPartThatIsNotInThePlan()
    {
        var exception = await Should.ThrowAsync<ResourceNotFoundException>(() =>
            Save.ExecuteAsync(Move(to: "travel"), CancellationToken.None));

        exception.Message.ShouldContain("travel");
    }

    [Fact]
    public async Task Save_RefusesAMoveTheDomainRejects()
    {
        await Should.ThrowAsync<DomainRuleException>(() =>
            Save.ExecuteAsync(Move(cents: 0), CancellationToken.None));
    }

    [Fact]
    public async Task Remove_TakesTheMoveOutAndSucceedsWhenItIsGone()
    {
        await Save.ExecuteAsync(Move(), CancellationToken.None);
        var remove = new RemoveIncomeSplitMove(_moves);

        await remove.ExecuteAsync("m1", CancellationToken.None);
        await remove.ExecuteAsync("m1", CancellationToken.None);

        (await List.ExecuteAsync("2026-11", CancellationToken.None)).ShouldBeEmpty();
    }
}
