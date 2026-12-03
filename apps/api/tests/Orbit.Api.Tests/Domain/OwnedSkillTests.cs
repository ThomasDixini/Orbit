using Orbit.Api.Domain;
using Orbit.Api.Domain.Jobs;
using Shouldly;

namespace Orbit.Api.Tests.Domain;

public class OwnedSkillTests
{
    [Fact]
    public void Create_NormalizesTheNameAndDerivesTheKey()
    {
        var skill = OwnedSkill.Create("  Domain   Driven Design ");

        (skill.Name, skill.Key).ShouldBe(("Domain Driven Design", "domain driven design"));
    }

    [Fact]
    public void Create_RejectsABlankName()
    {
        var exception = Should.Throw<DomainRuleException>(() => OwnedSkill.Create("   "));

        exception.Message.ShouldContain("\"\"");
    }

    [Fact]
    public void Create_RejectsANameOverTheLimit()
    {
        var exception = Should.Throw<DomainRuleException>(() => OwnedSkill.Create(new string('s', 41)));

        exception.Message.ShouldContain(new string('s', 41));
    }

    [Fact]
    public void Restore_KeepsTheStoredNameAndDerivesTheKey()
    {
        var skill = OwnedSkill.Restore("C#");

        (skill.Name, skill.Key).ShouldBe(("C#", "c#"));
    }
}
