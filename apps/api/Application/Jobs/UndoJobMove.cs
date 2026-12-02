using Orbit.Api.Domain;
using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Application.Jobs;

/// <summary>Takes back the last status change of a job.</summary>
public sealed class UndoJobMove(IJobApplicationRepository jobs, TimeProvider clock)
{
    /// <summary>
    /// Removes the last status change of an existing job; an unknown id is a not-found error.
    /// </summary>
    /// <example><code>await undoJobMove.ExecuteAsync("j1", ct);</code></example>
    public async Task<JobApplication> ExecuteAsync(string jobId, CancellationToken cancellationToken)
    {
        var id = EntityId.Require(jobId, "job id");
        var stored = await jobs.FindAsync(id, cancellationToken)
            ?? throw ResourceNotFoundException.For("job", id);
        var undone = stored.WithLastMoveUndone(clock.GetUtcNow());
        await jobs.SaveAsync(undone, cancellationToken);
        return undone;
    }
}
