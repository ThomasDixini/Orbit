using Orbit.Api.Domain;
using Orbit.Api.Domain.Jobs;
using Shouldly;

namespace Orbit.Api.Tests.Domain;

public class SkillRequirementTests
{
    [Fact]
    public void Create_KeepsTheTypedNameWithoutPaddingAndDerivesTheKey()
    {
        var requirement = SkillRequirement.Create("  C#  ", RequirementLevel.Required);

        (requirement.Name, requirement.Key, requirement.Level).ShouldBe(("C#", "c#", RequirementLevel.Required));
    }

    [Fact]
    public void Create_AcceptsTheDesiredLevel()
    {
        SkillRequirement.Create("Docker", RequirementLevel.Desired).Level.ShouldBe(RequirementLevel.Desired);
    }

    [Fact]
    public void Create_RejectsABlankName()
    {
        var exception = Should.Throw<DomainRuleException>(() =>
            SkillRequirement.Create("  ", RequirementLevel.Required));

        exception.Message.ShouldContain("\"\"");
    }

    [Fact]
    public void Create_RejectsAnUndefinedLevel()
    {
        var exception = Should.Throw<DomainRuleException>(() =>
            SkillRequirement.Create("C#", (RequirementLevel)9));

        exception.Message.ShouldContain("9");
    }

    [Fact]
    public void Restore_KeepsANameTodaysRulesWouldReject()
    {
        var longName = new string('x', SkillName.MaxLength + 5);

        var requirement = SkillRequirement.Restore(longName, RequirementLevel.Desired);

        (requirement.Name, requirement.Key).ShouldBe((longName, longName));
    }
}
