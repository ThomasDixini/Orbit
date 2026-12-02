using Orbit.Api.Domain;
using Orbit.Api.Domain.Jobs;
using Shouldly;

namespace Orbit.Api.Tests.Domain;

public class JobDetailsTests
{
    private static JobDetails Build(
        string title = "Backend Developer",
        string company = "Acme",
        JobSource source = JobSource.LinkedIn,
        WorkMode workMode = WorkMode.Remote,
        string? url = null,
        string? notes = null,
        IReadOnlyList<SkillRequirement>? requirements = null) =>
        JobDetails.Create(title, company, source, workMode, url, notes, requirements ?? []);

    [Fact]
    public void Create_TrimsTitleAndCompany()
    {
        var details = Build(title: "  Backend Developer ", company: " Acme  ");

        (details.Title, details.Company).ShouldBe(("Backend Developer", "Acme"));
    }

    [Fact]
    public void Create_KeepsSourceAndWorkMode()
    {
        var details = Build(source: JobSource.Gupy, workMode: WorkMode.Hybrid);

        (details.Source, details.WorkMode).ShouldBe((JobSource.Gupy, WorkMode.Hybrid));
    }

    [Fact]
    public void Create_RejectsABlankTitle()
    {
        var exception = Should.Throw<DomainRuleException>(() => Build(title: "   "));

        exception.Message.ShouldContain("\"   \"");
    }

    [Fact]
    public void Create_RejectsATitleOverTheLimit()
    {
        var exception = Should.Throw<DomainRuleException>(() => Build(title: new string('t', 81)));

        exception.Message.ShouldContain("81 characters");
    }

    [Fact]
    public void Create_RejectsABlankCompany()
    {
        var exception = Should.Throw<DomainRuleException>(() => Build(company: " "));

        exception.Message.ShouldContain("\" \"");
    }

    [Fact]
    public void Create_RejectsACompanyOverTheLimit()
    {
        var exception = Should.Throw<DomainRuleException>(() => Build(company: new string('c', 81)));

        exception.Message.ShouldContain("81 characters");
    }

    [Fact]
    public void Create_RejectsAnUndefinedSource()
    {
        var exception = Should.Throw<DomainRuleException>(() => Build(source: (JobSource)77));

        exception.Message.ShouldContain("77");
    }

    [Fact]
    public void Create_RejectsAnUndefinedWorkMode()
    {
        var exception = Should.Throw<DomainRuleException>(() => Build(workMode: (WorkMode)55));

        exception.Message.ShouldContain("55");
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void Create_TurnsABlankUrlIntoNull(string? url)
    {
        Build(url: url).Url.ShouldBeNull();
    }

    [Theory]
    [InlineData("https://jobs.example.com/42")]
    [InlineData("http://jobs.example.com/42")]
    public void Create_AcceptsHttpAndHttpsUrls(string url)
    {
        Build(url: url).Url.ShouldBe(url);
    }

    [Fact]
    public void Create_TrimsTheUrl()
    {
        Build(url: "  https://jobs.example.com/42 ").Url.ShouldBe("https://jobs.example.com/42");
    }

    [Theory]
    [InlineData("ftp://files.example.com/job")]
    [InlineData("/jobs/42")]
    [InlineData("jobs.example.com/42")]
    public void Create_RejectsAUrlThatIsNotAnAbsoluteWebAddress(string url)
    {
        var exception = Should.Throw<DomainRuleException>(() => Build(url: url));

        exception.Message.ShouldContain($"\"{url}\"");
    }

    [Fact]
    public void Create_AcceptsAUrlOfExactlyTheLimit()
    {
        var url = "https://example.com/" + new string('a', JobDetails.MaxUrlLength - 20);

        Build(url: url).Url.ShouldBe(url);
    }

    [Fact]
    public void Create_RejectsAUrlOverTheLimit()
    {
        var url = "https://example.com/" + new string('a', JobDetails.MaxUrlLength - 19);

        var exception = Should.Throw<DomainRuleException>(() => Build(url: url));

        exception.Message.ShouldContain("501 characters");
    }

    [Fact]
    public void Create_TurnsNullNotesIntoAnEmptyText()
    {
        Build(notes: null).Notes.ShouldBe("");
    }

    [Fact]
    public void Create_KeepsNotesExactlyAsTyped()
    {
        Build(notes: "\n  First line  ").Notes.ShouldBe("\n  First line  ");
    }

    [Fact]
    public void Create_AcceptsNotesOfExactlyTheLimit()
    {
        Build(notes: new string('n', JobDetails.MaxNotesLength)).Notes.Length.ShouldBe(JobDetails.MaxNotesLength);
    }

    [Fact]
    public void Create_RejectsNotesOverTheLimit()
    {
        var exception = Should.Throw<DomainRuleException>(() => Build(notes: new string('n', 4001)));

        exception.Message.ShouldContain("4001");
    }

    [Fact]
    public void Create_KeepsTheRequirementsInOrder()
    {
        var requirements = new[]
        {
            SkillRequirement.Create("C#", RequirementLevel.Required),
            SkillRequirement.Create("Docker", RequirementLevel.Desired),
        };

        Build(requirements: requirements).Requirements.Select(item => item.Key).ShouldBe(["c#", "docker"]);
    }

    [Fact]
    public void Create_AcceptsExactlyTheMaximumNumberOfRequirements()
    {
        var requirements = NumberedRequirements(JobDetails.MaxRequirements);

        Build(requirements: requirements).Requirements.Count.ShouldBe(JobDetails.MaxRequirements);
    }

    [Fact]
    public void Create_RejectsTooManyRequirements()
    {
        var exception = Should.Throw<DomainRuleException>(() =>
            Build(requirements: NumberedRequirements(31)));

        exception.Message.ShouldContain("31");
    }

    [Fact]
    public void Create_RejectsTwoRequirementsWithTheSameKey()
    {
        var requirements = new[]
        {
            SkillRequirement.Create("C#", RequirementLevel.Required),
            SkillRequirement.Create(" c# ", RequirementLevel.Desired),
        };

        var exception = Should.Throw<DomainRuleException>(() => Build(requirements: requirements));

        exception.Message.ShouldContain("\"c#\"");
    }

    [Fact]
    public void Restore_KeepsDetailsTodaysRulesWouldReject()
    {
        var details = JobDetails.Restore(
            "  ", "Acme", JobSource.Other, WorkMode.OnSite, "ftp://old", "", NumberedRequirements(40));

        (details.Title, details.Url, details.Requirements.Count).ShouldBe(("  ", "ftp://old", 40));
    }

    private static SkillRequirement[] NumberedRequirements(int count) =>
        Enumerable.Range(1, count)
            .Select(number => SkillRequirement.Create($"Skill {number}", RequirementLevel.Required))
            .ToArray();
}
