using Orbit.Api.Domain;
using Orbit.Api.Domain.Finances;
using Shouldly;

namespace Orbit.Api.Tests.Domain;

public class IncomeSplitMoveTests
{
    [Fact]
    public void Create_KeepsWhatWasGiven()
    {
        var move = IncomeSplitMove.Create("m1", "2026-11", "fun", "invest", 20000);

        (move.Id, move.Month, move.FromPartId, move.ToPartId, move.AmountCents)
            .ShouldBe(("m1", "2026-11", "fun", "invest", 20000L));
    }

    [Theory]
    [InlineData("2026-13")]
    [InlineData("2026-1")]
    [InlineData("November")]
    [InlineData("")]
    public void Create_RejectsAMonthThatDoesNotLookLikeYearAndMonth(string month)
    {
        var exception = Should.Throw<DomainRuleException>(() =>
            IncomeSplitMove.Create("m1", month, "fun", "invest", 100));

        exception.Message.ShouldContain("2026-11");
    }

    [Fact]
    public void Create_RejectsMovingMoneyToTheSamePart()
    {
        var exception = Should.Throw<DomainRuleException>(() =>
            IncomeSplitMove.Create("m1", "2026-11", "fun", "fun", 100));

        exception.Message.ShouldContain("\"fun\"");
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-5)]
    [InlineData(MoneyTransaction.MaxAbsoluteAmountCents + 1)]
    public void Create_RejectsAnAmountOutOfRange(long amountCents)
    {
        var exception = Should.Throw<DomainRuleException>(() =>
            IncomeSplitMove.Create("m1", "2026-11", "fun", "invest", amountCents));

        exception.Message.ShouldContain(amountCents.ToString());
    }

    [Fact]
    public void Create_RejectsAMalformedId()
    {
        Should.Throw<DomainRuleException>(() => IncomeSplitMove.Create("m 1", "2026-11", "fun", "invest", 100));
    }
}
