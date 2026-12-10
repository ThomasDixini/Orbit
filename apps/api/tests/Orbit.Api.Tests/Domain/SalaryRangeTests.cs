using Orbit.Api.Domain;
using Orbit.Api.Domain.Jobs;
using Shouldly;

namespace Orbit.Api.Tests.Domain;

public class SalaryRangeTests
{
    [Fact]
    public void Create_KeepsTheAmountsAndPeriodAndUpperCasesTheCurrency()
    {
        var salary = SalaryRange.Create(12000, 15000, " brl ", PayPeriod.Month);

        (salary.Min, salary.Max, salary.Currency, salary.Period).ShouldBe((12000, 15000, "BRL", PayPeriod.Month));
    }

    [Fact]
    public void Create_AcceptsASingleFigure()
    {
        var salary = SalaryRange.Create(90000, 90000, "USD", PayPeriod.Year);

        (salary.Min, salary.Max).ShouldBe((90000, 90000));
    }

    [Theory]
    [InlineData(0, 100)]
    [InlineData(-5, 100)]
    [InlineData(200, 100)]
    [InlineData(1, 100_000_001)]
    public void Create_RejectsAmountsOutOfOrderOrRange(int min, int max)
    {
        var exception = Should.Throw<DomainRuleException>(
            () => SalaryRange.Create(min, max, "BRL", PayPeriod.Month));

        exception.Message.ShouldContain($"{min}-{max}");
    }

    [Theory]
    [InlineData("R$")]
    [InlineData("REAL")]
    [InlineData("")]
    public void Create_RejectsACurrencyThatIsNotAThreeLetterCode(string currency)
    {
        var exception = Should.Throw<DomainRuleException>(
            () => SalaryRange.Create(1, 2, currency, PayPeriod.Month));

        exception.Message.ShouldContain($"\"{currency}\"");
    }

    [Fact]
    public void Create_RejectsAnUndefinedPeriod()
    {
        var exception = Should.Throw<DomainRuleException>(
            () => SalaryRange.Create(1, 2, "BRL", (PayPeriod)9));

        exception.Message.ShouldContain("9");
    }
}
