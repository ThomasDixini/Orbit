using Orbit.Api.Domain;
using Orbit.Api.Domain.Jobs;
using Shouldly;

namespace Orbit.Api.Tests.Domain;

public class SkillNameTests
{
    [Fact]
    public void Require_TrimsAndCollapsesInnerWhitespace()
    {
        SkillName.Require("  Domain \t  Driven   Design ").ShouldBe("Domain Driven Design");
    }

    [Fact]
    public void Require_AcceptsANameOfExactlyTheLimit()
    {
        SkillName.Require(new string('s', SkillName.MaxLength)).Length.ShouldBe(SkillName.MaxLength);
    }

    [Fact]
    public void Require_RejectsABlankName()
    {
        var exception = Should.Throw<DomainRuleException>(() => SkillName.Require("   "));

        exception.Message.ShouldContain("\"\"");
    }

    [Fact]
    public void Require_RejectsANameOverTheLimit()
    {
        var exception = Should.Throw<DomainRuleException>(() => SkillName.Require(new string('s', 41)));

        exception.Message.ShouldContain(new string('s', 41));
    }

    [Fact]
    public void KeyOf_IsTheSameForDifferentSpellings()
    {
        SkillName.KeyOf("C#").ShouldBe(SkillName.KeyOf(" c# "));
    }

    [Fact]
    public void KeyOf_IsTheLowerCaseName()
    {
        SkillName.KeyOf("Domain  Driven Design").ShouldBe("domain driven design");
    }

    [Fact]
    public void KeyOf_RejectsABlankName()
    {
        Should.Throw<DomainRuleException>(() => SkillName.KeyOf(" "));
    }
}
