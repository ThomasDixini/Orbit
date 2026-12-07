using Orbit.Api.Domain;
using Orbit.Api.Domain.Finances;
using Shouldly;

namespace Orbit.Api.Tests.Domain;

public class SinkingFundLedgerTests
{
    private static readonly DateOnly Due = new(2027, 1, 15);

    private static SinkingFundClosure Closure(SinkingFundClosureChoice? choice = null, DateOnly? due = null)
    {
        var closure = SinkingFundClosure.Restore("ipva", due ?? Due, 120000, null);
        return choice is { } chosen ? closure.Decided(chosen) : closure;
    }

    private static SinkingFundMovement SetAside(long cents, DateOnly? day = null) => new(day ?? Due.AddDays(-30), cents);

    [Fact]
    public void Replay_AddsUpDepositsAndTakesOutWithdrawals()
    {
        var ledger = SinkingFundLedger.Replay([SetAside(40000), SetAside(-5000)], []);

        (ledger.HeldCents, ledger.Pending).ShouldBe((35000L, null));
    }

    [Fact]
    public void Replay_CarriesOverWhatWasLeftWhileNoChoiceWasMade()
    {
        var ledger = SinkingFundLedger.Replay([SetAside(130000)], [Closure()]);

        ledger.HeldCents.ShouldBe(10000);
        (ledger.Pending!.HeldCents, ledger.Pending.SurplusCents).ShouldBe((130000L, 10000L));
    }

    [Fact]
    public void Replay_EmptiesTheFundOnceTheChoiceIsReset()
    {
        var ledger = SinkingFundLedger.Replay(
            [SetAside(130000), SetAside(2000, Due.AddDays(1))], [Closure(SinkingFundClosureChoice.Reset)]);

        (ledger.HeldCents, ledger.Pending).ShouldBe((2000L, null));
    }

    [Fact]
    public void Replay_AsksNothingWhenTheBillTookEverything()
    {
        var ledger = SinkingFundLedger.Replay([SetAside(90000)], [Closure()]);

        (ledger.HeldCents, ledger.Pending).ShouldBe((0L, null));
    }

    [Fact]
    public void Replay_CountsMoneyDatedOnTheDueDateInTheCycleThatEnds()
    {
        var ledger = SinkingFundLedger.Replay([SetAside(130000, Due)], [Closure(SinkingFundClosureChoice.Reset)]);

        ledger.HeldCents.ShouldBe(0);
    }

    [Fact]
    public void Replay_WaitsOnTheEarliestUndecidedCycleEnd()
    {
        var nextDue = Due.AddYears(1);

        var ledger = SinkingFundLedger.Replay(
            [SetAside(130000), SetAside(130000, nextDue.AddDays(-1))], [Closure(due: nextDue), Closure()]);

        ledger.Pending!.Closure.DueDate.ShouldBe(Due);
        ledger.HeldCents.ShouldBe(20000);
    }

    [Fact]
    public void Decided_RejectsAnUnknownChoice()
    {
        var exception = Should.Throw<DomainRuleException>(() => Closure().Decided((SinkingFundClosureChoice)9));

        exception.Message.ShouldContain("received 9");
    }
}
