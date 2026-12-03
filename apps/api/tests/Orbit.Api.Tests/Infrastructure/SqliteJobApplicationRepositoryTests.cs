using Orbit.Api.Domain.Jobs;
using Orbit.Api.Infrastructure.Sqlite;
using Shouldly;

namespace Orbit.Api.Tests.Infrastructure;

/// <summary>Job applications stored in SQLite, per user.</summary>
public sealed class SqliteJobApplicationRepositoryTests : IAsyncLifetime, IDisposable
{
    private static readonly DateTimeOffset Created = new(2026, 11, 10, 9, 0, 0, TimeSpan.Zero);
    private static readonly DateOnly Day = new(2026, 11, 10);

    private readonly TemporarySqliteDatabase _database = new();
    private readonly SqliteConnectionFactory _connections;
    private readonly SqliteJobApplicationRepository _jobs;

    public SqliteJobApplicationRepositoryTests()
    {
        _connections = TestUsers.FactoryFor(_database);
        _jobs = new SqliteJobApplicationRepository(_connections);
    }

    public Task InitializeAsync() =>
        TestUsers.CreateSchemaAsync(_connections, TestUsers.DefaultId, TestUsers.OtherId);

    public Task DisposeAsync() => Task.CompletedTask;

    public void Dispose() => _database.Dispose();

    private static JobDetails NewDetails(
        string title = "Backend Dev", string? url = null, string notes = "",
        JobSource source = JobSource.Gupy, WorkMode workMode = WorkMode.Remote,
        params SkillRequirement[] requirements) =>
        JobDetails.Create(title, "Acme", source, workMode, url, notes, requirements);

    private static JobApplication NewJob(string id, DateTimeOffset updatedAt, string title = "Backend Dev") =>
        JobApplication.Restore(
            id, NewDetails(title), [new JobStatusChange(JobStatus.Saved, Day)], Created, updatedAt);

    [Fact]
    public async Task Find_ReadsBackEveryFieldOfAJobWithALink()
    {
        var details = NewDetails(
            "Backend Dev", "https://acme.test/jobs/1", "Line one\r\n'quoted' \"text\" 🚀", JobSource.Referral,
            WorkMode.Hybrid, SkillRequirement.Create("C#", RequirementLevel.Required));
        var job = JobApplication.Restore(
            "j1", details, [new JobStatusChange(JobStatus.Saved, Day)], Created, Created.AddHours(1));
        await _jobs.SaveAsync(job, CancellationToken.None);

        var found = await _jobs.FindAsync("j1", CancellationToken.None);

        (found!.Details.Title, found.Details.Company, found.Details.Source, found.Details.WorkMode, found.Details.Url, found.Details.Notes)
            .ShouldBe(("Backend Dev", "Acme", JobSource.Referral, WorkMode.Hybrid, "https://acme.test/jobs/1", "Line one\r\n'quoted' \"text\" 🚀"));
    }

    [Fact]
    public async Task Find_ReadsBackAJobWithoutALinkAsNull()
    {
        await _jobs.SaveAsync(NewJob("j1", Created), CancellationToken.None);

        var found = await _jobs.FindAsync("j1", CancellationToken.None);

        found!.Details.Url.ShouldBeNull();
    }

    [Fact]
    public async Task Find_ReadsBackTheRequirementsInOrderWithTheirLevels()
    {
        var details = NewDetails(requirements:
        [
            SkillRequirement.Create("SQL", RequirementLevel.Desired),
            SkillRequirement.Create("C#", RequirementLevel.Required),
            SkillRequirement.Create("Docker", RequirementLevel.Desired),
        ]);
        await _jobs.SaveAsync(JobApplication.Create("j1", details, JobStatus.Saved, Day, Created), CancellationToken.None);

        var found = await _jobs.FindAsync("j1", CancellationToken.None);

        found!.Details.Requirements.Select(item => (item.Name, item.Key, item.Level)).ShouldBe(
        [
            ("SQL", "sql", RequirementLevel.Desired),
            ("C#", "c#", RequirementLevel.Required),
            ("Docker", "docker", RequirementLevel.Desired),
        ]);
    }

    [Fact]
    public async Task Find_ReadsBackTheStatusHistoryInOrderWithItsDates()
    {
        var job = JobApplication.Create("j1", NewDetails(), JobStatus.Saved, new DateOnly(2026, 11, 1), Created)
            .MovedTo(JobStatus.Applied, new DateOnly(2026, 11, 3), Created)
            .MovedTo(JobStatus.Interview, new DateOnly(2026, 11, 3), Created);
        await _jobs.SaveAsync(job, CancellationToken.None);

        var found = await _jobs.FindAsync("j1", CancellationToken.None);

        found!.StatusChanges.ShouldBe(
        [
            new JobStatusChange(JobStatus.Saved, new DateOnly(2026, 11, 1)),
            new JobStatusChange(JobStatus.Applied, new DateOnly(2026, 11, 3)),
            new JobStatusChange(JobStatus.Interview, new DateOnly(2026, 11, 3)),
        ]);
        found.Status.ShouldBe(JobStatus.Interview);
    }

    [Theory]
    [InlineData(JobSource.LinkedIn)]
    [InlineData(JobSource.Gupy)]
    [InlineData(JobSource.Indeed)]
    [InlineData(JobSource.Glassdoor)]
    [InlineData(JobSource.Referral)]
    [InlineData(JobSource.CompanySite)]
    [InlineData(JobSource.Other)]
    public async Task Find_ReadsBackEverySource(JobSource source)
    {
        await _jobs.SaveAsync(JobApplication.Create("j1", NewDetails(source: source), JobStatus.Saved, Day, Created), CancellationToken.None);

        var found = await _jobs.FindAsync("j1", CancellationToken.None);

        found!.Details.Source.ShouldBe(source);
    }

    [Theory]
    [InlineData(WorkMode.Remote)]
    [InlineData(WorkMode.Hybrid)]
    [InlineData(WorkMode.OnSite)]
    public async Task Find_ReadsBackEveryWorkMode(WorkMode workMode)
    {
        await _jobs.SaveAsync(JobApplication.Create("j1", NewDetails(workMode: workMode), JobStatus.Saved, Day, Created), CancellationToken.None);

        var found = await _jobs.FindAsync("j1", CancellationToken.None);

        found!.Details.WorkMode.ShouldBe(workMode);
    }

    [Theory]
    [InlineData(JobStatus.Saved)]
    [InlineData(JobStatus.Applied)]
    [InlineData(JobStatus.InReview)]
    [InlineData(JobStatus.Interview)]
    [InlineData(JobStatus.Offer)]
    [InlineData(JobStatus.Rejected)]
    public async Task Find_ReadsBackEveryStatus(JobStatus status)
    {
        await _jobs.SaveAsync(JobApplication.Create("j1", NewDetails(), status, Day, Created), CancellationToken.None);

        var found = await _jobs.FindAsync("j1", CancellationToken.None);

        found!.Status.ShouldBe(status);
    }

    [Theory]
    [InlineData(RequirementLevel.Required)]
    [InlineData(RequirementLevel.Desired)]
    public async Task Find_ReadsBackEveryRequirementLevel(RequirementLevel level)
    {
        var details = NewDetails(requirements: [SkillRequirement.Create("C#", level)]);
        await _jobs.SaveAsync(JobApplication.Create("j1", details, JobStatus.Saved, Day, Created), CancellationToken.None);

        var found = await _jobs.FindAsync("j1", CancellationToken.None);

        found!.Details.Requirements.Single().Level.ShouldBe(level);
    }

    [Fact]
    public async Task Timestamps_KeepTheSameInstantAfterARoundTrip()
    {
        var local = new DateTimeOffset(2026, 11, 10, 20, 30, 15, 123, TimeSpan.FromHours(-3));
        var job = JobApplication.Restore("j1", NewDetails(), [new JobStatusChange(JobStatus.Saved, Day)], local, local.AddMinutes(1));
        await _jobs.SaveAsync(job, CancellationToken.None);

        var found = await _jobs.FindAsync("j1", CancellationToken.None);

        (found!.CreatedAt.UtcDateTime, found.UpdatedAt.UtcDateTime).ShouldBe((local.UtcDateTime, local.AddMinutes(1).UtcDateTime));
    }

    [Fact]
    public async Task Find_AnUnknownIdIsNull()
    {
        (await _jobs.FindAsync("missing", CancellationToken.None)).ShouldBeNull();
    }

    [Fact]
    public async Task Save_TwiceReplacesTheDetailsAndRequirementsKeepingOneRow()
    {
        var first = NewDetails("First", requirements:
        [
            SkillRequirement.Create("C#", RequirementLevel.Required),
            SkillRequirement.Create("SQL", RequirementLevel.Desired),
        ]);
        var job = JobApplication.Create("j1", first, JobStatus.Saved, Day, Created);
        await _jobs.SaveAsync(job, CancellationToken.None);
        var second = NewDetails("Second", "https://acme.test/2", requirements: [SkillRequirement.Create("Go", RequirementLevel.Desired)]);

        await _jobs.SaveAsync(job.Edited(second, Created.AddHours(1)), CancellationToken.None);

        var all = await _jobs.ListAsync(CancellationToken.None);

        all.Select(item => $"{item.Details.Title}|{item.Details.Url}|{string.Join(",", item.Details.Requirements.Select(r => r.Name))}")
            .ShouldBe(["Second|https://acme.test/2|Go"]);
    }

    [Fact]
    public async Task Save_AfterUndoingTheLastMoveStoresFewerStatusChanges()
    {
        var moved = JobApplication.Create("j1", NewDetails(), JobStatus.Saved, Day, Created)
            .MovedTo(JobStatus.Applied, Day, Created);
        await _jobs.SaveAsync(moved, CancellationToken.None);

        await _jobs.SaveAsync(moved.WithLastMoveUndone(Created.AddHours(1)), CancellationToken.None);

        var found = await _jobs.FindAsync("j1", CancellationToken.None);
        found!.StatusChanges.ShouldBe([new JobStatusChange(JobStatus.Saved, Day)]);
    }

    [Fact]
    public async Task Save_AfterDroppingAllRequirementsStoresNone()
    {
        var job = JobApplication.Create(
            "j1", NewDetails(requirements: [SkillRequirement.Create("C#", RequirementLevel.Required)]), JobStatus.Saved, Day, Created);
        await _jobs.SaveAsync(job, CancellationToken.None);

        await _jobs.SaveAsync(job.Edited(NewDetails(), Created.AddHours(1)), CancellationToken.None);

        (await _jobs.FindAsync("j1", CancellationToken.None))!.Details.Requirements.ShouldBeEmpty();
    }

    [Fact]
    public async Task Save_KeepsTheOriginalCreatedAtAndStoresTheNewUpdatedAt()
    {
        await _jobs.SaveAsync(NewJob("j1", Created), CancellationToken.None);
        var edited = JobApplication.Restore(
            "j1", NewDetails("Edited"), [new JobStatusChange(JobStatus.Saved, Day)], Created.AddDays(5), Created.AddDays(6));

        await _jobs.SaveAsync(edited, CancellationToken.None);

        var found = await _jobs.FindAsync("j1", CancellationToken.None);
        (found!.CreatedAt, found.UpdatedAt).ShouldBe((Created, Created.AddDays(6)));
    }

    [Fact]
    public async Task List_OrdersByUpdatedDescendingThenIdWithEachJobsOwnChildren()
    {
        await _jobs.SaveAsync(NewJob("b", Created.AddHours(1)), CancellationToken.None);
        await _jobs.SaveAsync(NewJob("a", Created.AddHours(1)), CancellationToken.None);
        await _jobs.SaveAsync(NewJob("old", Created), CancellationToken.None);
        var withSkill = NewDetails(requirements: [SkillRequirement.Create("C#", RequirementLevel.Required)]);
        await _jobs.SaveAsync(
            JobApplication.Restore("new", withSkill, [new JobStatusChange(JobStatus.Offer, Day)], Created, Created.AddHours(2)),
            CancellationToken.None);

        var all = await _jobs.ListAsync(CancellationToken.None);

        all.Select(item => (item.Id, item.Details.Requirements.Count, item.Status))
            .ShouldBe([("new", 1, JobStatus.Offer), ("a", 0, JobStatus.Saved), ("b", 0, JobStatus.Saved), ("old", 0, JobStatus.Saved)]);
    }

    [Fact]
    public async Task Delete_RemovesTheJobAndItsRequirementsAndHistoryRows()
    {
        var details = NewDetails(requirements: [SkillRequirement.Create("C#", RequirementLevel.Required)]);
        await _jobs.SaveAsync(JobApplication.Create("j1", details, JobStatus.Saved, Day, Created), CancellationToken.None);

        await _jobs.DeleteAsync("j1", CancellationToken.None);

        var rows = (await CountAsync("job_applications"), await CountAsync("job_requirements"), await CountAsync("job_status_changes"));
        rows.ShouldBe((0, 0, 0));
    }

    [Fact]
    public async Task Delete_AnUnknownIdIsIgnored()
    {
        await _jobs.SaveAsync(NewJob("j1", Created), CancellationToken.None);

        await _jobs.DeleteAsync("missing", CancellationToken.None);

        (await _jobs.ListAsync(CancellationToken.None)).Count.ShouldBe(1);
    }

    [Fact]
    public async Task TwoUsers_StoreTheSameJobIdWithoutSeeingEachOther()
    {
        var others = new SqliteJobApplicationRepository(TestUsers.FactoryFor(_database, TestUsers.OtherId));
        await _jobs.SaveAsync(NewJob("j1", Created, "Mine"), CancellationToken.None);
        await others.SaveAsync(NewJob("j1", Created, "Theirs"), CancellationToken.None);

        var mine = await _jobs.FindAsync("j1", CancellationToken.None);
        var theirs = await others.FindAsync("j1", CancellationToken.None);

        (mine!.Details.Title, theirs!.Details.Title).ShouldBe(("Mine", "Theirs"));
    }

    [Fact]
    public async Task Queries_NeverSeeAnotherUsersJobs()
    {
        var others = new SqliteJobApplicationRepository(TestUsers.FactoryFor(_database, TestUsers.OtherId));
        await others.SaveAsync(NewJob("j1", Created), CancellationToken.None);

        var seen = (
            (await _jobs.ListAsync(CancellationToken.None)).Count,
            (await _jobs.FindAsync("j1", CancellationToken.None)) is null);

        seen.ShouldBe((0, true));
    }

    [Fact]
    public async Task Save_NeverOverwritesAnotherUsersJobOrItsChildren()
    {
        var others = new SqliteJobApplicationRepository(TestUsers.FactoryFor(_database, TestUsers.OtherId));
        var theirs = NewDetails("Theirs", requirements: [SkillRequirement.Create("C#", RequirementLevel.Required)]);
        await others.SaveAsync(JobApplication.Create("j1", theirs, JobStatus.Saved, Day, Created), CancellationToken.None);

        await _jobs.SaveAsync(NewJob("j1", Created.AddHours(1), "Mine"), CancellationToken.None);

        var kept = await others.FindAsync("j1", CancellationToken.None);
        (kept!.Details.Title, kept.Details.Requirements.Count).ShouldBe(("Theirs", 1));
    }

    [Fact]
    public async Task Delete_NeverRemovesAnotherUsersJob()
    {
        var others = new SqliteJobApplicationRepository(TestUsers.FactoryFor(_database, TestUsers.OtherId));
        await others.SaveAsync(NewJob("j1", Created), CancellationToken.None);

        await _jobs.DeleteAsync("j1", CancellationToken.None);

        (await others.FindAsync("j1", CancellationToken.None)).ShouldNotBeNull();
    }

    [Fact]
    public async Task Find_AnUnknownSourceNamesTheValueAndTheExpectedSources()
    {
        await _jobs.SaveAsync(NewJob("j1", Created), CancellationToken.None);
        await SetColumnAsync("source", "Newspaper");

        var failure = await Should.ThrowAsync<InvalidOperationException>(() => _jobs.FindAsync("j1", CancellationToken.None));

        failure.Message.ShouldContain("'Newspaper'");
        failure.Message.ShouldContain("LinkedIn, Gupy");
    }

    private async Task<long> CountAsync(string table)
    {
        await using var connection = await _connections.OpenAsync(CancellationToken.None);
        var counts = await SqliteCommands.QueryAsync(
            connection, $"SELECT COUNT(*) FROM {table}", reader => reader.GetInt64(0), CancellationToken.None);
        return counts.Single();
    }

    private async Task SetColumnAsync(string column, string value)
    {
        await using var connection = await _connections.OpenAsync(CancellationToken.None);
        await SqliteCommands.ExecuteAsync(
            connection, $"UPDATE job_applications SET {column} = $value", CancellationToken.None, ("$value", value));
    }
}
