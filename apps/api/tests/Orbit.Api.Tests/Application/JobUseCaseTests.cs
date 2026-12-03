using Orbit.Api.Application;
using Orbit.Api.Application.Jobs;
using Orbit.Api.Domain;
using Orbit.Api.Domain.Jobs;
using Orbit.Api.Tests.Fakes;
using Shouldly;

namespace Orbit.Api.Tests.Application;

public class JobUseCaseTests
{
    private static readonly DateTimeOffset Start = new(2026, 11, 10, 9, 0, 0, TimeSpan.Zero);
    private static readonly DateOnly Nov3 = new(2026, 11, 3);
    private static readonly DateOnly Nov5 = new(2026, 11, 5);
    private readonly InMemoryJobApplicationRepository _jobs = new();

    private static FixedTimeProvider ClockAt(DateTimeOffset moment) => new(moment, TimeZoneInfo.Utc);

    private static SaveJobCommand Command(
        string id = "j1", string title = "Backend dev", IReadOnlyList<RequirementInput>? requirements = null,
        JobStatus initialStatus = JobStatus.Saved, DateOnly? on = null) =>
        new(id, title, "Acme", JobSource.LinkedIn, WorkMode.Remote, null, null,
            requirements ?? [], initialStatus, on ?? Nov3);

    private Task<JobApplication> SaveAsync(SaveJobCommand command, DateTimeOffset moment) =>
        new SaveJob(_jobs, ClockAt(moment)).ExecuteAsync(command, CancellationToken.None);

    private Task<JobApplication> MoveAsync(string id, JobStatus status, DateOnly on, DateTimeOffset moment) =>
        new MoveJob(_jobs, ClockAt(moment)).ExecuteAsync(new MoveJobCommand(id, status, on), CancellationToken.None);

    private Task<JobApplication> UndoAsync(string id, DateTimeOffset moment) =>
        new UndoJobMove(_jobs, ClockAt(moment)).ExecuteAsync(id, CancellationToken.None);

    [Fact]
    public async Task Save_CreatesAJobWhoseHistoryStartsWithTheInitialStatus()
    {
        var job = await SaveAsync(Command(initialStatus: JobStatus.Applied), Start);

        job.StatusChanges.ShouldBe([new JobStatusChange(JobStatus.Applied, Nov3)]);
        (job.CreatedAt, job.UpdatedAt).ShouldBe((Start, Start));
        (await _jobs.FindAsync("j1", CancellationToken.None)).ShouldBe(job);
    }

    [Fact]
    public async Task Save_BuildsOneRequirementPerInput()
    {
        RequirementInput[] inputs = [new("C#", RequirementLevel.Required), new("Docker", RequirementLevel.Desired)];

        var job = await SaveAsync(Command(requirements: inputs), Start);

        job.Details.Requirements.Select(requirement => (requirement.Name, requirement.Level))
            .ShouldBe([("C#", RequirementLevel.Required), ("Docker", RequirementLevel.Desired)]);
    }

    [Fact]
    public async Task Save_EditsAnExistingJobKeepingItsHistoryAndCreationTime()
    {
        await SaveAsync(Command(), Start);
        await MoveAsync("j1", JobStatus.Applied, Nov5, Start.AddHours(1));

        var edited = await SaveAsync(Command(title: "Senior dev"), Start.AddHours(2));

        edited.Details.Title.ShouldBe("Senior dev");
        edited.StatusChanges.Count.ShouldBe(2);
        (edited.CreatedAt, edited.UpdatedAt).ShouldBe((Start, Start.AddHours(2)));
    }

    [Fact]
    public async Task Save_IgnoresTheInitialStatusAndDayWhenEditing()
    {
        await SaveAsync(Command(), Start);

        var edited = await SaveAsync(Command(initialStatus: JobStatus.Offer, on: Nov5), Start.AddHours(1));

        edited.StatusChanges.ShouldBe([new JobStatusChange(JobStatus.Saved, Nov3)]);
    }

    [Fact]
    public async Task Save_RejectsAnInvalidId()
    {
        var exception = await Should.ThrowAsync<DomainRuleException>(() => SaveAsync(Command(id: "  "), Start));

        exception.Message.ShouldNotBeEmpty();
    }

    [Fact]
    public async Task Save_RejectsInvalidDetailsWithoutStoringTheJob()
    {
        await Should.ThrowAsync<DomainRuleException>(() => SaveAsync(Command(title: "   "), Start));

        (await _jobs.ListAsync(CancellationToken.None)).ShouldBeEmpty();
    }

    [Fact]
    public async Task Save_RejectsADuplicateRequirementIgnoringCase()
    {
        RequirementInput[] inputs = [new("C#", RequirementLevel.Required), new("c#", RequirementLevel.Desired)];

        var exception = await Should.ThrowAsync<DomainRuleException>(() =>
            SaveAsync(Command(requirements: inputs), Start));

        exception.Message.ShouldContain("c#");
    }

    [Fact]
    public async Task Move_AppendsTheStatusChange()
    {
        await SaveAsync(Command(), Start);

        var moved = await MoveAsync("j1", JobStatus.Applied, Nov5, Start.AddHours(1));

        moved.StatusChanges.ShouldBe([new(JobStatus.Saved, Nov3), new(JobStatus.Applied, Nov5)]);
        (moved.Status, moved.UpdatedAt).ShouldBe((JobStatus.Applied, Start.AddHours(1)));
    }

    [Fact]
    public async Task Move_RepeatingTheLastMoveReturnsTheStoredJobWithoutSaving()
    {
        await SaveAsync(Command(), Start);
        await MoveAsync("j1", JobStatus.Applied, Nov5, Start.AddHours(1));
        var savesBefore = _jobs.SaveCount;

        var retried = await MoveAsync("j1", JobStatus.Applied, Nov5, Start.AddHours(2));

        retried.StatusChanges.Count.ShouldBe(2);
        retried.UpdatedAt.ShouldBe(Start.AddHours(1));
        _jobs.SaveCount.ShouldBe(savesBefore);
    }

    [Fact]
    public async Task Move_ToTheSameStatusOnAnotherDayIsRejected()
    {
        await SaveAsync(Command(), Start);

        await Should.ThrowAsync<DomainRuleException>(() => MoveAsync("j1", JobStatus.Saved, Nov5, Start));
    }

    [Fact]
    public async Task Move_RejectsAnUnknownJob()
    {
        var exception = await Should.ThrowAsync<ResourceNotFoundException>(() =>
            MoveAsync("missing", JobStatus.Applied, Nov5, Start));

        exception.Message.ShouldContain("\"missing\"");
    }

    [Fact]
    public async Task UndoMove_RemovesTheLastStatusChange()
    {
        await SaveAsync(Command(), Start);
        await MoveAsync("j1", JobStatus.Applied, Nov5, Start.AddHours(1));

        var undone = await UndoAsync("j1", Start.AddHours(2));

        undone.StatusChanges.ShouldBe([new JobStatusChange(JobStatus.Saved, Nov3)]);
        undone.UpdatedAt.ShouldBe(Start.AddHours(2));
    }

    [Fact]
    public async Task UndoMove_RejectsAJobWithASingleChange()
    {
        await SaveAsync(Command(), Start);

        await Should.ThrowAsync<DomainRuleException>(() => UndoAsync("j1", Start.AddHours(1)));
    }

    [Fact]
    public async Task UndoMove_RejectsAnUnknownJob()
    {
        await Should.ThrowAsync<ResourceNotFoundException>(() => UndoAsync("missing", Start));
    }

    [Fact]
    public async Task Delete_RemovesTheJobAndIgnoresAnUnknownId()
    {
        await SaveAsync(Command(), Start);
        var deleteJob = new DeleteJob(_jobs);

        await deleteJob.ExecuteAsync("j1", CancellationToken.None);
        await deleteJob.ExecuteAsync("j1", CancellationToken.None);

        (await _jobs.ListAsync(CancellationToken.None)).ShouldBeEmpty();
    }

    [Fact]
    public async Task Delete_RejectsAnInvalidId()
    {
        await Should.ThrowAsync<DomainRuleException>(() =>
            new DeleteJob(_jobs).ExecuteAsync(" ", CancellationToken.None));
    }

    [Fact]
    public async Task List_ReturnsTheMostRecentlyUpdatedFirst()
    {
        await SaveAsync(Command(id: "old"), Start);
        await SaveAsync(Command(id: "new"), Start.AddHours(1));

        var jobs = await new ListJobs(_jobs).ExecuteAsync(CancellationToken.None);

        jobs.Select(job => job.Id).ShouldBe(["new", "old"]);
    }
}
