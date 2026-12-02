using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Application.Jobs;

/// <summary>Lists every job the user tracks.</summary>
public sealed class ListJobs(IJobApplicationRepository jobs)
{
    /// <summary>
    /// Returns all jobs in the order the repository gives them.
    /// </summary>
    /// <example><code>var all = await listJobs.ExecuteAsync(ct);</code></example>
    public Task<IReadOnlyList<JobApplication>> ExecuteAsync(CancellationToken cancellationToken)
    {
        return jobs.ListAsync(cancellationToken);
    }
}
