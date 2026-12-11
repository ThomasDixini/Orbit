using Orbit.Api.Domain;
using Orbit.Api.Domain.Finances;
using Shouldly;

namespace Orbit.Api.Tests.Domain;

public class MoneyTransactionTests
{
    private static readonly DateOnly Day = new(2026, 10, 31);

    private static MoneyTransaction Groceries(long amountCents = -28640, string description = "Groceries") =>
        MoneyTransaction.Create("tx1", Day, description, "food", "credit-card", amountCents);

    [Fact]
    public void Create_TrimsTheDescription()
    {
        Groceries(description: "  Groceries ").Description.ShouldBe("Groceries");
    }

    [Theory]
    [InlineData(950000, true)]
    [InlineData(-28640, false)]
    public void Create_TellsIncomeFromExpenseByTheSign(long amountCents, bool isIncome)
    {
        Groceries(amountCents).IsIncome.ShouldBe(isIncome);
    }

    [Fact]
    public void Create_RejectsAZeroAmount()
    {
        var exception = Should.Throw<DomainRuleException>(() => Groceries(0));

        exception.Message.ShouldContain("received 0");
    }

    [Theory]
    [InlineData(1_000_000_001)]
    [InlineData(-1_000_000_001)]
    public void Create_RejectsAnAmountPastTheLimit(long amountCents)
    {
        Should.Throw<DomainRuleException>(() => Groceries(amountCents));
    }

    [Fact]
    public void Create_AcceptsAnAmountAtTheLimit()
    {
        Groceries(-MoneyTransaction.MaxAbsoluteAmountCents).AmountCents.ShouldBe(-1_000_000_000);
    }

    [Fact]
    public void Create_RejectsABlankDescription()
    {
        Should.Throw<DomainRuleException>(() => Groceries(description: "   "));
    }

    [Fact]
    public void Create_RejectsAMalformedAccountId()
    {
        var exception = Should.Throw<DomainRuleException>(() =>
            MoneyTransaction.Create("tx1", Day, "Groceries", "food", "credit card", -100));

        exception.Message.ShouldContain("\"credit card\"");
    }

    [Fact]
    public void Create_RejectsAFundAndAnInvestmentTogether()
    {
        var exception = Should.Throw<DomainRuleException>(() => MoneyTransaction.Create(
            "tx1", Day, "Broker", "food", "checking", -100, "ipva", InvestmentLink.Create("petr4", null, null)));

        exception.Message.ShouldContain("\"ipva\"");
    }

    [Fact]
    public void Create_RejectsAnIdTooLongForTheInvestmentMovement()
    {
        var id = new string('a', MoneyTransaction.MaxLinkedIdLength + 1);

        var create = () => MoneyTransaction.Create(
            id, Day, "Broker", "food", "checking", -100, investment: InvestmentLink.Create("rdb", null, null));

        Should.Throw<DomainRuleException>(create).Message.ShouldContain($"at most {MoneyTransaction.MaxLinkedIdLength}");
    }

    [Theory]
    [InlineData(-40000, 40000)]
    [InlineData(5000, -5000)]
    public void SinkingFundCents_SetsAsideMoneyGoingOutAndTakesBackMoneyComingIn(long amountCents, long fundCents)
    {
        Groceries(amountCents).SinkingFundCents.ShouldBe(fundCents);
    }

    [Fact]
    public void InvestmentMovementId_PrefixesTheTransactionId()
    {
        Groceries().InvestmentMovementId.ShouldBe("tx-tx1");
    }

    [Theory]
    [InlineData(10_000_000_000L, null)]
    [InlineData(null, 3845L)]
    [InlineData(0L, 3845L)]
    public void InvestmentLink_RejectsUnitsWithoutAPriceOrBelowOne(long? quantity, long? price)
    {
        var exception = Should.Throw<DomainRuleException>(() => InvestmentLink.Create("petr4", quantity, price));

        exception.Message.ShouldContain("\"petr4\"");
    }

    [Fact]
    public void InvestmentLink_WithUnitsAndPriceIsATrade()
    {
        InvestmentLink.Create("petr4", 10_000_000_000, 3845).IsTrade.ShouldBeTrue();
    }
}
