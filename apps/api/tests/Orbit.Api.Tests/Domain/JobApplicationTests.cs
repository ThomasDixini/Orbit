using Orbit.Api.Domain;
using Orbit.Api.Domain.Jobs;
using Shouldly;

namespace Orbit.Api.Tests.Domain;

public class JobApplicationTests
{
    private static readonly DateTimeOffset Created = new(2026, 11, 10, 9, 0, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset Later = Created.AddHours(3);
    private static readonly DateOnly Today = new(2026, 11, 10);

    private static JobDetails NewDetails(string title = "Backend Developer") =>
        JobDetails.Create(title, "Acme", JobSource.LinkedIn, WorkMode.Remote, null, null, []);

    private static JobApplication NewJob(JobStatus status = JobStatus.Saved) =>
        JobApplication.Create("j1", NewDetails(), status, Today, Created);

    [Fact]
    public void Create_StartsTheHistoryWithTheInitialStatus()
    {
        var job = JobApplication.Create("j1", NewDetails(), JobStatus.Applied, Today.AddDays(-2), Created);

        job.StatusChanges.ShouldBe([new JobStatusChange(JobStatus.Applied, Today.AddDays(-2))]);
    }

    [Fact]
    public void Create_SetsTheStatusAndBothTimestamps()
    {
        var job = NewJob(JobStatus.Offer);

        (job.Id, job.Status, job.CreatedAt, job.UpdatedAt).ShouldBe(("j1", JobStatus.Offer, Created, Created));
    }

    [Fact]
    public void Create_RejectsAnInvalidId()
    {
        var exception = Should.Throw<DomainRuleException>(() =>
            JobApplication.Create("bad id", NewDetails(), JobStatus.Saved, Today, Created));

        exception.Message.ShouldContain("\"bad id\"");
    }

    [Fact]
    public void Create_RejectsAnUndefinedInitialStatus()
    {
        var exception = Should.Throw<DomainRuleException>(() =>
            JobApplication.Create("j1", NewDetails(), (JobStatus)88, Today, Created));

        exception.Message.ShouldContain("88");
    }

    [Fact]
    public void Create_AcceptsADayExactlyOneDayAfterTheUtcDate()
    {
        var job = JobApplication.Create("j1", NewDetails(), JobStatus.Saved, Today.AddDays(1), Created);

        job.StatusChanges[0].On.ShouldBe(Today.AddDays(1));
    }

    [Fact]
    public void Create_RejectsADayTwoDaysAfterTheUtcDate()
    {
        var exception = Should.Throw<DomainRuleException>(() =>
            JobApplication.Create("j1", NewDetails(), JobStatus.Saved, Today.AddDays(2), Created));

        exception.Message.ShouldContain("\"2026-11-12\"");
    }

    [Fact]
    public void Create_UsesTheUtcDateOfNowForTheFutureLimit()
    {
        var lateInTheEvening = new DateTimeOffset(2026, 11, 10, 22, 0, 0, TimeSpan.FromHours(-3));

        var job = JobApplication.Create("j1", NewDetails(), JobStatus.Saved, new DateOnly(2026, 11, 12), lateInTheEvening);

        job.StatusChanges[0].On.ShouldBe(new DateOnly(2026, 11, 12));
    }

    [Fact]
    public void Edited_KeepsHistoryIdAndCreatedAtAndMovesUpdatedAt()
    {
        var job = NewJob().MovedTo(JobStatus.Applied, Today, Created);

        var edited = job.Edited(NewDetails("Senior Developer"), Later);

        (edited.Id, edited.Details.Title, edited.StatusChanges, edited.CreatedAt, edited.UpdatedAt)
            .ShouldBe(("j1", "Senior Developer", job.StatusChanges, Created, Later));
    }

    [Fact]
    public void MovedTo_AppendsTheChangeAndUpdatesTheStatus()
    {
        var moved = NewJob().MovedTo(JobStatus.Applied, Today.AddDays(1), Later);

        (moved.Status, moved.StatusChanges.Count, moved.StatusChanges[^1])
            .ShouldBe((JobStatus.Applied, 2, new JobStatusChange(JobStatus.Applied, Today.AddDays(1))));
    }

    [Fact]
    public void MovedTo_KeepsCreatedAtAndMovesUpdatedAt()
    {
        var moved = NewJob().MovedTo(JobStatus.Applied, Today, Later);

        (moved.CreatedAt, moved.UpdatedAt).ShouldBe((Created, Later));
    }

    [Fact]
    public void MovedTo_AcceptsTheSameDayAsTheLastChange()
    {
        var moved = NewJob().MovedTo(JobStatus.Applied, Today, Later);

        moved.StatusChanges[^1].On.ShouldBe(Today);
    }

    [Fact]
    public void MovedTo_AllowsGoingBackToAnEarlierStage()
    {
        var job = NewJob().MovedTo(JobStatus.Interview, Today, Created);

        job.MovedTo(JobStatus.Applied, Today, Later).Status.ShouldBe(JobStatus.Applied);
    }

    [Fact]
    public void MovedTo_RejectsTheCurrentStatus()
    {
        var exception = Should.Throw<DomainRuleException>(() => NewJob().MovedTo(JobStatus.Saved, Today, Later));

        exception.Message.ShouldContain("\"Saved\"");
    }

    [Fact]
    public void MovedTo_RejectsADayBeforeTheLastChange()
    {
        var exception = Should.Throw<DomainRuleException>(() =>
            NewJob().MovedTo(JobStatus.Applied, Today.AddDays(-1), Later));

        exception.Message.ShouldContain("\"2026-11-09\"");
    }

    [Fact]
    public void MovedTo_AcceptsADayExactlyOneDayAfterTheUtcDate()
    {
        var moved = NewJob().MovedTo(JobStatus.Applied, Today.AddDays(1), Later);

        moved.StatusChanges[^1].On.ShouldBe(Today.AddDays(1));
    }

    [Fact]
    public void MovedTo_RejectsADayTwoDaysAfterTheUtcDate()
    {
        var exception = Should.Throw<DomainRuleException>(() =>
            NewJob().MovedTo(JobStatus.Applied, Today.AddDays(2), Later));

        exception.Message.ShouldContain("\"2026-11-12\"");
    }

    [Fact]
    public void MovedTo_RejectsAnUndefinedStatus()
    {
        var exception = Should.Throw<DomainRuleException>(() => NewJob().MovedTo((JobStatus)66, Today, Later));

        exception.Message.ShouldContain("66");
    }

    [Fact]
    public void MovedTo_AcceptsTheHundredthChange()
    {
        var job = JobWithChanges(JobApplication.MaxStatusChanges - 1);

        job.MovedTo(NextStatus(job), Today, Later).StatusChanges.Count.ShouldBe(JobApplication.MaxStatusChanges);
    }

    [Fact]
    public void MovedTo_RejectsAChangeBeyondTheHundredth()
    {
        var job = JobWithChanges(JobApplication.MaxStatusChanges);

        var exception = Should.Throw<DomainRuleException>(() => job.MovedTo(NextStatus(job), Today, Later));

        exception.Message.ShouldContain("101");
    }

    [Fact]
    public void WithLastMoveUndone_DropsTheLastChangeAndRestoresThePreviousStatus()
    {
        var job = NewJob().MovedTo(JobStatus.Applied, Today, Created);

        var undone = job.WithLastMoveUndone(Later);

        (undone.Status, undone.StatusChanges.Count, undone.CreatedAt, undone.UpdatedAt)
            .ShouldBe((JobStatus.Saved, 1, Created, Later));
    }

    [Fact]
    public void WithLastMoveUndone_RejectsAJobWithASingleChange()
    {
        var exception = Should.Throw<DomainRuleException>(() => NewJob().WithLastMoveUndone(Later));

        exception.Message.ShouldContain("received 1");
    }

    [Fact]
    public void Restore_KeepsTheStoredValuesWithoutTodaysRules()
    {
        var changes = new[] { new JobStatusChange(JobStatus.Saved, Today.AddDays(30)) };

        var job = JobApplication.Restore("j1", NewDetails(), changes, Created, Later);

        (job.Status, job.StatusChanges[0].On, job.CreatedAt, job.UpdatedAt)
            .ShouldBe((JobStatus.Saved, Today.AddDays(30), Created, Later));
    }

    private static JobApplication JobWithChanges(int count)
    {
        var job = NewJob();
        while (job.StatusChanges.Count < count)
        {
            job = job.MovedTo(NextStatus(job), Today, Created);
        }
        return job;
    }

    private static JobStatus NextStatus(JobApplication job) =>
        job.Status == JobStatus.Saved ? JobStatus.Applied : JobStatus.Saved;
}
