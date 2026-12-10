using Orbit.Api.Domain;

namespace Orbit.Api.Application.Jobs;

/// <summary>Deletes a posting; deleting one already gone succeeds, so retries are harmless.</summary>
public sealed class DeleteJobPosting(IJobPostingRepository postings)
{
    /// <summary>
    /// Validates the id and removes the posting if it exists. A job in the funnel with the same id stays.
    /// </summary>
    /// <example><code>await deleteJobPosting.ExecuteAsync("li-1", ct);</code></example>
    public Task ExecuteAsync(string postingId, CancellationToken cancellationToken)
    {
        return postings.DeleteAsync(EntityId.Require(postingId, "job posting id"), cancellationToken);
    }
}
