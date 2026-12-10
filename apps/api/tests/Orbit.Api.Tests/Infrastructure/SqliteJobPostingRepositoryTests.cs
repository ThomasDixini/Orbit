using Orbit.Api.Domain.Jobs;
using Orbit.Api.Infrastructure.Sqlite;
using Shouldly;

namespace Orbit.Api.Tests.Infrastructure;

/// <summary>Job postings stored in SQLite, per user.</summary>
public sealed class SqliteJobPostingRepositoryTests : IAsyncLifetime, IDisposable
{
    private static readonly DateTimeOffset Created = new(2026, 12, 9, 9, 0, 0, TimeSpan.Zero);
    private static readonly DateOnly Dec1 = new(2026, 12, 1);
    private static readonly DateOnly Dec5 = new(2026, 12, 5);

    private readonly TemporarySqliteDatabase _database = new();
    private readonly SqliteConnectionFactory _connections;
    private readonly SqliteJobPostingRepository _postings;

    public SqliteJobPostingRepositoryTests()
    {
        _connections = TestUsers.FactoryFor(_database);
        _postings = new SqliteJobPostingRepository(_connections);
    }

    public Task InitializeAsync() =>
        TestUsers.CreateSchemaAsync(_connections, TestUsers.DefaultId, TestUsers.OtherId);

    public Task DisposeAsync() => Task.CompletedTask;

    public void Dispose() => _database.Dispose();

    private static JobPosting NewPosting(
        string id, DateOnly seenOn, string title = "Backend Dev", SalaryRange? salary = null,
        params SkillRequirement[] requirements) =>
        JobPosting.Restore(
            id,
            JobDetails.Create(title, "Acme", JobSource.Indeed, WorkMode.Hybrid, null, "", requirements),
            PostingProfile.Create(Seniority.Senior, "US", "en", salary),
            seenOn, Created, Created);

    [Fact]
    public async Task Find_ReadsBackEveryFieldWithTheSalary()
    {
        var posting = JobPosting.Restore(
            "gh-1",
            JobDetails.Create(
                "Backend Dev", "Acme", JobSource.CompanySite, WorkMode.Remote, "https://acme.test/jobs/1",
                "Payments 'team' 🚀", [SkillRequirement.Create("C#", RequirementLevel.Required)]),
            PostingProfile.Create(Seniority.Lead, "US", "en", SalaryRange.Create(120000, 150000, "USD", PayPeriod.Year)),
            Dec5, Created, Created.AddHours(1));
        await _postings.SaveAsync(posting, CancellationToken.None);

        var found = (await _postings.FindAsync("gh-1", CancellationToken.None))!;

        (found.Details.Title, found.Details.Source, found.Details.WorkMode, found.Details.Url, found.Details.Notes)
            .ShouldBe(("Backend Dev", JobSource.CompanySite, WorkMode.Remote, "https://acme.test/jobs/1", "Payments 'team' 🚀"));
        (found.Profile.Seniority, found.Profile.Country, found.Profile.Language).ShouldBe((Seniority.Lead, "US", "en"));
        (found.Profile.Salary!.Min, found.Profile.Salary.Max, found.Profile.Salary.Currency, found.Profile.Salary.Period)
            .ShouldBe((120000, 150000, "USD", PayPeriod.Year));
        (found.SeenOn, found.CreatedAt, found.UpdatedAt).ShouldBe((Dec5, Created, Created.AddHours(1)));
        found.Details.Requirements.Single().Name.ShouldBe("C#");
    }

    [Fact]
    public async Task Find_ReadsBackAPostingWithoutSalaryOrLinkAsNull()
    {
        await _postings.SaveAsync(NewPosting("li-1", Dec1), CancellationToken.None);

        var found = (await _postings.FindAsync("li-1", CancellationToken.None))!;

        (found.Profile.Salary, found.Details.Url).ShouldBe((null, null));
    }

    [Fact]
    public async Task Find_AnUnknownIdIsNull()
    {
        (await _postings.FindAsync("missing", CancellationToken.None)).ShouldBeNull();
    }

    [Fact]
    public async Task Save_ReplacesTheStoredPostingAndItsRequirements()
    {
        await _postings.SaveAsync(
            NewPosting("li-1", Dec1, requirements: [SkillRequirement.Create("Java", RequirementLevel.Required)]),
            CancellationToken.None);

        await _postings.SaveAsync(
            NewPosting("li-1", Dec1, "Senior Dev", requirements:
                [SkillRequirement.Create("C#", RequirementLevel.Required), SkillRequirement.Create("Azure", RequirementLevel.Desired)]),
            CancellationToken.None);

        var found = (await _postings.FindAsync("li-1", CancellationToken.None))!;
        found.Details.Title.ShouldBe("Senior Dev");
        found.Details.Requirements.Select(requirement => (requirement.Name, requirement.Level))
            .ShouldBe([("C#", RequirementLevel.Required), ("Azure", RequirementLevel.Desired)]);
    }

    [Fact]
    public async Task Save_NeverMovesTheDaySeenOrTheCreationTime()
    {
        await _postings.SaveAsync(NewPosting("li-1", Dec1), CancellationToken.None);

        var later = JobPosting.Restore(
            "li-1", NewPosting("x", Dec1).Details, NewPosting("x", Dec1).Profile, Dec5,
            Created.AddDays(4), Created.AddDays(4));
        await _postings.SaveAsync(later, CancellationToken.None);

        var found = (await _postings.FindAsync("li-1", CancellationToken.None))!;
        (found.SeenOn, found.CreatedAt, found.UpdatedAt).ShouldBe((Dec1, Created, Created.AddDays(4)));
    }

    [Fact]
    public async Task ListSeenSince_ReturnsThePostingsFromThatDayMostRecentFirstWithTheirRequirements()
    {
        await _postings.SaveAsync(NewPosting("old", Dec1.AddDays(-1)), CancellationToken.None);
        await _postings.SaveAsync(
            NewPosting("b", Dec1, requirements: [SkillRequirement.Create("C#", RequirementLevel.Required)]),
            CancellationToken.None);
        await _postings.SaveAsync(NewPosting("a", Dec1), CancellationToken.None);
        await _postings.SaveAsync(NewPosting("new", Dec5), CancellationToken.None);

        var listed = await _postings.ListSeenSinceAsync(Dec1, CancellationToken.None);

        listed.Select(posting => (posting.Id, posting.Details.Requirements.Count))
            .ShouldBe([("new", 0), ("a", 0), ("b", 1)]);
    }

    [Fact]
    public async Task ListSeenSince_TheEarliestDayListsEverything()
    {
        await _postings.SaveAsync(NewPosting("li-1", Dec1), CancellationToken.None);

        (await _postings.ListSeenSinceAsync(DateOnly.MinValue, CancellationToken.None)).Count.ShouldBe(1);
    }

    [Fact]
    public async Task Delete_RemovesThePostingAndItsRequirementRows()
    {
        await _postings.SaveAsync(
            NewPosting("li-1", Dec1, requirements: [SkillRequirement.Create("C#", RequirementLevel.Required)]),
            CancellationToken.None);

        await _postings.DeleteAsync("li-1", CancellationToken.None);

        (await CountAsync("job_postings"), await CountAsync("job_posting_requirements")).ShouldBe((0, 0));
    }

    [Fact]
    public async Task TwoUsers_StoreTheSamePostingIdWithoutSeeingEachOther()
    {
        var others = new SqliteJobPostingRepository(TestUsers.FactoryFor(_database, TestUsers.OtherId));
        await _postings.SaveAsync(NewPosting("li-1", Dec1, "Mine"), CancellationToken.None);
        await others.SaveAsync(NewPosting("li-1", Dec1, "Theirs"), CancellationToken.None);

        var mine = await _postings.ListSeenSinceAsync(DateOnly.MinValue, CancellationToken.None);
        var theirs = await others.ListSeenSinceAsync(DateOnly.MinValue, CancellationToken.None);

        (mine.Single().Details.Title, theirs.Single().Details.Title).ShouldBe(("Mine", "Theirs"));
    }

    private async Task<long> CountAsync(string table)
    {
        await using var connection = await _connections.OpenAsync(CancellationToken.None);
        var counts = await SqliteCommands.QueryAsync(
            connection, $"SELECT COUNT(*) FROM {table}", reader => reader.GetInt64(0), CancellationToken.None);
        return counts.Single();
    }
}
