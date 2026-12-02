namespace Orbit.Api.Domain.Jobs;

/// <summary>
/// A job the user is tracking: its details and the dated history of the statuses it went through.
/// The current status is the last one in the history.
/// </summary>
public sealed class JobApplication
{
    public const int MaxStatusChanges = 100;

    public string Id { get; }
    public JobDetails Details { get; }
    public IReadOnlyList<JobStatusChange> StatusChanges { get; }
    public DateTimeOffset CreatedAt { get; }
    public DateTimeOffset UpdatedAt { get; }

    /// <summary>The status reached by the last change.</summary>
    public JobStatus Status => StatusChanges[^1].Status;

    private JobApplication(
        string id, JobDetails details, IReadOnlyList<JobStatusChange> statusChanges,
        DateTimeOffset createdAt, DateTimeOffset updatedAt)
    {
        Id = id;
        Details = details;
        StatusChanges = statusChanges;
        CreatedAt = createdAt;
        UpdatedAt = updatedAt;
    }

    /// <summary>Builds a job whose history starts with the given status on the given day.</summary>
    /// <example><code>JobApplication.Create("j1", details, JobStatus.Saved, new DateOnly(2026, 11, 3), now).Status; // Saved</code></example>
    public static JobApplication Create(
        string id, JobDetails details, JobStatus initialStatus, DateOnly on, DateTimeOffset now)
    {
        var first = NewChange(initialStatus, on, now);
        return new JobApplication(EntityId.Require(id, "job id"), details, [first], now, now);
    }

    /// <summary>
    /// Rebuilds a stored job as it was saved, without today's rules, so a stricter rule never makes an
    /// old job unreadable.
    /// </summary>
    /// <example><code>JobApplication.Restore("j1", details, changes, created, updated);</code></example>
    internal static JobApplication Restore(
        string id, JobDetails details, IReadOnlyList<JobStatusChange> statusChanges,
        DateTimeOffset createdAt, DateTimeOffset updatedAt) =>
        new(id, details, statusChanges, createdAt, updatedAt);

    /// <summary>Returns the job with new details, keeping its history and creation time.</summary>
    /// <example><code>job.Edited(newDetails, now).StatusChanges; // same history</code></example>
    public JobApplication Edited(JobDetails details, DateTimeOffset now) =>
        new(Id, details, StatusChanges, CreatedAt, now);

    /// <summary>
    /// Returns the job moved to another status on a day not before the last change; the move is added to
    /// the history.
    /// </summary>
    /// <example><code>job.MovedTo(JobStatus.Applied, new DateOnly(2026, 11, 5), now).Status; // Applied</code></example>
    public JobApplication MovedTo(JobStatus status, DateOnly on, DateTimeOffset now)
    {
        var change = NewChange(status, on, now);
        RequireRoomForAnotherChange();
        RequireDifferentStatus(status);
        RequireNotBeforeLastChange(on);
        return new JobApplication(Id, Details, [.. StatusChanges, change], CreatedAt, now);
    }

    /// <summary>Returns the job without its last status change; a job always keeps at least one.</summary>
    /// <example><code>job.WithLastMoveUndone(now).StatusChanges.Count; // one less</code></example>
    public JobApplication WithLastMoveUndone(DateTimeOffset now)
    {
        if (StatusChanges.Count < 2)
        {
            throw new DomainRuleException(
                $"Expected a job with at least 2 status changes to undo the last one, received {StatusChanges.Count}");
        }
        return new JobApplication(Id, Details, StatusChanges.Take(StatusChanges.Count - 1).ToArray(), CreatedAt, now);
    }

    private static JobStatusChange NewChange(JobStatus status, DateOnly on, DateTimeOffset now)
    {
        if (!Enum.IsDefined(status))
        {
            throw new DomainRuleException(
                $"Expected a job status of Saved, Applied, InReview, Interview, Offer or Rejected, received {(int)status}");
        }
        RequireNotFarInTheFuture(on, now);
        return new JobStatusChange(status, on);
    }

    // One day of slack: the local date of a user behind UTC can be a day ahead of the UTC one.
    private static void RequireNotFarInTheFuture(DateOnly on, DateTimeOffset now)
    {
        var latest = DateOnly.FromDateTime(now.UtcDateTime).AddDays(1);
        if (on <= latest) return;
        throw new DomainRuleException(
            $"Expected the status change day to be {latest:yyyy-MM-dd} or earlier, received \"{on:yyyy-MM-dd}\"");
    }

    private void RequireRoomForAnotherChange()
    {
        if (StatusChanges.Count < MaxStatusChanges) return;
        throw new DomainRuleException(
            $"Expected at most {MaxStatusChanges} status changes per job, received {StatusChanges.Count + 1}");
    }

    private void RequireDifferentStatus(JobStatus status)
    {
        if (status != Status) return;
        throw new DomainRuleException(
            $"Expected a status other than the current one, received \"{status}\" again");
    }

    private void RequireNotBeforeLastChange(DateOnly on)
    {
        var last = StatusChanges[^1].On;
        if (on >= last) return;
        throw new DomainRuleException(
            $"Expected the status change day to be {last:yyyy-MM-dd} or later, received \"{on:yyyy-MM-dd}\"");
    }
}
