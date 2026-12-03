using Orbit.Api.Domain;
using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Application.Jobs;

public sealed record MoveJobCommand(string Id, JobStatus Status, DateOnly On);

/// <summary>Moves a job to another status on a day; repeating the move just made changes nothing.</summary>
public sealed class MoveJob(IJobApplicationRepository jobs, TimeProvider clock)
{
    /// <summary>
    /// Adds the move to an existing job's history; when the last change already is this status on this day
    /// (an offline retry) the stored job is returned untouched. An unknown id is a not-found error.
    /// </summary>
    /// <example><code>await moveJob.ExecuteAsync(new MoveJobCommand("j1", JobStatus.Applied, day), ct);</code></example>
    public async Task<JobApplication> ExecuteAsync(MoveJobCommand command, CancellationToken cancellationToken)
    {
        var id = EntityId.Require(command.Id, "job id");
        var stored = await jobs.FindAsync(id, cancellationToken)
            ?? throw ResourceNotFoundException.For("job", id);
        if (stored.StatusChanges[^1] == new JobStatusChange(command.Status, command.On)) return stored;
        var moved = stored.MovedTo(command.Status, command.On, clock.GetUtcNow());
        await jobs.SaveAsync(moved, cancellationToken);
        return moved;
    }
}
