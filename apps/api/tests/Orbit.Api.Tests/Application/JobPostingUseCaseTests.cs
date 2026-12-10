using Orbit.Api.Application;
using Orbit.Api.Application.Jobs;
using Orbit.Api.Domain;
using Orbit.Api.Domain.Jobs;
using Orbit.Api.Tests.Fakes;
using Shouldly;

namespace Orbit.Api.Tests.Application;

public class JobPostingUseCaseTests
{
    private static readonly DateTimeOffset Start = new(2026, 12, 9, 9, 0, 0, TimeSpan.Zero);
    private static readonly DateOnly Dec1 = new(2026, 12, 1);
    private static readonly DateOnly Dec5 = new(2026, 12, 5);
    private readonly InMemoryJobPostingRepository _postings = new();

    private static SaveJobPostingCommand Command(
        string id = "li-1", string title = "Backend dev", DateOnly? seenOn = null,
        SalaryInput? salary = null, IReadOnlyList<RequirementInput>? requirements = null) =>
        new(id, title, "Acme", JobSource.LinkedIn, WorkMode.Remote, "https://acme.test/1", "Payments team",
            requirements ?? [], new PostingProfileInput(Seniority.Mid, "br", "pt", salary), seenOn ?? Dec1);

    private Task<JobPosting> SaveAsync(SaveJobPostingCommand command, DateTimeOffset moment) =>
        new SaveJobPosting(_postings, new FixedTimeProvider(moment, TimeZoneInfo.Utc))
            .ExecuteAsync(command, CancellationToken.None);

    [Fact]
    public async Task Save_CreatesThePostingWithItsDetailsAndProfile()
    {
        var posting = await SaveAsync(Command(salary: new SalaryInput(12000, 15000, "brl", PayPeriod.Month)), Start);

        (posting.Details.Title, posting.Details.Notes, posting.Profile.Country, posting.Profile.Salary!.Currency)
            .ShouldBe(("Backend dev", "Payments team", "BR", "BRL"));
        (await _postings.FindAsync("li-1", CancellationToken.None)).ShouldBe(posting);
    }

    [Fact]
    public async Task Save_BuildsOneRequirementPerInput()
    {
        RequirementInput[] inputs = [new("C#", RequirementLevel.Required), new("Docker", RequirementLevel.Desired)];

        var posting = await SaveAsync(Command(requirements: inputs), Start);

        posting.Details.Requirements.Select(requirement => (requirement.Name, requirement.Level))
            .ShouldBe([("C#", RequirementLevel.Required), ("Docker", RequirementLevel.Desired)]);
    }

    [Fact]
    public async Task Save_SeenAgainLaterKeepsTheFirstDayAndCreationTime()
    {
        await SaveAsync(Command(seenOn: Dec1), Start);

        var again = await SaveAsync(Command(title: "Backend dev II", seenOn: Dec5), Start.AddDays(4));

        (again.Details.Title, again.SeenOn, again.CreatedAt, again.UpdatedAt)
            .ShouldBe(("Backend dev II", Dec1, Start, Start.AddDays(4)));
    }

    [Fact]
    public async Task Save_RejectsAnInvalidIdBeforeLookingItUp()
    {
        await Should.ThrowAsync<DomainRuleException>(() => SaveAsync(Command(id: "li 1"), Start));
    }

    [Fact]
    public async Task List_ReturnsOnlyThePostingsSeenOnOrAfterTheDay()
    {
        await SaveAsync(Command(id: "old", seenOn: Dec1), Start);
        await SaveAsync(Command(id: "new", seenOn: Dec5), Start);

        var listed = await new ListJobPostings(_postings).ExecuteAsync(Dec5, CancellationToken.None);

        listed.Select(posting => posting.Id).ShouldBe(["new"]);
    }

    [Fact]
    public async Task Delete_RemovesThePostingAndIgnoresAnUnknownOne()
    {
        await SaveAsync(Command(), Start);
        var delete = new DeleteJobPosting(_postings);

        await delete.ExecuteAsync("li-1", CancellationToken.None);
        await delete.ExecuteAsync("li-1", CancellationToken.None);

        (await _postings.FindAsync("li-1", CancellationToken.None)).ShouldBeNull();
    }
}
