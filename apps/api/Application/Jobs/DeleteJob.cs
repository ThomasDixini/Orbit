using Orbit.Api.Domain;

namespace Orbit.Api.Application.Jobs;

/// <summary>Deletes a job; deleting one already gone succeeds, so retries are harmless.</summary>
public sealed class DeleteJob(IJobApplicationRepository jobs)
{
    /// <summary>
    /// Validates the id and removes the job if it exists.
    /// </summary>
    /// <example><code>await deleteJob.ExecuteAsync("j1", ct);</code></example>
    public Task ExecuteAsync(string jobId, CancellationToken cancellationToken)
    {
        return jobs.DeleteAsync(EntityId.Require(jobId, "job id"), cancellationToken);
    }
}
