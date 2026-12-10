using Orbit.Api.Domain;
using Orbit.Api.Domain.Jobs;
using Shouldly;

namespace Orbit.Api.Tests.Domain;

public class PostingProfileTests
{
    [Fact]
    public void Create_FixesTheCaseOfTheCodes()
    {
        var profile = PostingProfile.Create(Seniority.Senior, " us ", "EN", null);

        (profile.Seniority, profile.Country, profile.Language).ShouldBe((Seniority.Senior, "US", "en"));
    }

    [Fact]
    public void Create_KeepsTheSalary()
    {
        var salary = SalaryRange.Create(12000, 15000, "BRL", PayPeriod.Month);

        PostingProfile.Create(Seniority.Mid, "BR", "pt", salary).Salary.ShouldBe(salary);
    }

    [Fact]
    public void Create_AllowsNoSalary()
    {
        PostingProfile.Create(Seniority.Unspecified, "BR", "pt", null).Salary.ShouldBeNull();
    }

    [Theory]
    [InlineData("BRA")]
    [InlineData("B")]
    [InlineData("B1")]
    [InlineData("")]
    public void Create_RejectsACountryThatIsNotTwoLetters(string country)
    {
        var exception = Should.Throw<DomainRuleException>(
            () => PostingProfile.Create(Seniority.Mid, country, "pt", null));

        exception.Message.ShouldContain($"\"{country}\"");
    }

    [Theory]
    [InlineData("por")]
    [InlineData("p")]
    [InlineData("p1")]
    public void Create_RejectsALanguageThatIsNotTwoLetters(string language)
    {
        var exception = Should.Throw<DomainRuleException>(
            () => PostingProfile.Create(Seniority.Mid, "BR", language, null));

        exception.Message.ShouldContain($"\"{language}\"");
    }

    [Fact]
    public void Create_RejectsAnUndefinedSeniority()
    {
        var exception = Should.Throw<DomainRuleException>(
            () => PostingProfile.Create((Seniority)42, "BR", "pt", null));

        exception.Message.ShouldContain("42");
    }
}
