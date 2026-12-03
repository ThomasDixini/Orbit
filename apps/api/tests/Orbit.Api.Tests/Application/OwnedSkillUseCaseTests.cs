using Orbit.Api.Application.Jobs;
using Orbit.Api.Domain;
using Orbit.Api.Tests.Fakes;
using Shouldly;

namespace Orbit.Api.Tests.Application;

public class OwnedSkillUseCaseTests
{
    private readonly InMemoryOwnedSkillRepository _skills = new();

    private Task AddAsync(string name) => new AddOwnedSkill(_skills).ExecuteAsync(name, CancellationToken.None);

    private Task RemoveAsync(string name) => new RemoveOwnedSkill(_skills).ExecuteAsync(name, CancellationToken.None);

    private async Task<string[]> ListNamesAsync()
    {
        var skills = await new ListOwnedSkills(_skills).ExecuteAsync(CancellationToken.None);
        return skills.Select(skill => skill.Name).ToArray();
    }

    [Fact]
    public async Task Add_ReturnsTheSkillWithItsTrimmedNameAndKey()
    {
        var skill = await new AddOwnedSkill(_skills).ExecuteAsync("  C#  ", CancellationToken.None);

        (skill.Name, skill.Key).ShouldBe(("C#", "c#"));
        (await ListNamesAsync()).ShouldBe(["C#"]);
    }

    [Fact]
    public async Task Add_TwiceWithDifferentCaseKeepsOneSkillWithTheLatestSpelling()
    {
        await AddAsync("docker");
        await AddAsync("Docker");

        (await ListNamesAsync()).ShouldBe(["Docker"]);
    }

    [Fact]
    public async Task Add_RejectsABlankName()
    {
        await Should.ThrowAsync<DomainRuleException>(() => AddAsync("   "));

        (await ListNamesAsync()).ShouldBeEmpty();
    }

    [Fact]
    public async Task Remove_DeletesTheSkillByAnySpelling()
    {
        await AddAsync("C#");

        await RemoveAsync("  c# ");

        (await ListNamesAsync()).ShouldBeEmpty();
    }

    [Fact]
    public async Task Remove_IgnoresAnUnknownSkill()
    {
        await AddAsync("C#");

        await RemoveAsync("Go");

        (await ListNamesAsync()).ShouldBe(["C#"]);
    }

    [Fact]
    public async Task List_OrdersByNameIgnoringCase()
    {
        await AddAsync("docker");
        await AddAsync("C#");
        await AddAsync("Azure");

        (await ListNamesAsync()).ShouldBe(["Azure", "C#", "docker"]);
    }
}
