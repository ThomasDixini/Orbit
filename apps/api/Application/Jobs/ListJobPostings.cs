using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Application.Jobs;

/// <summary>Lists the postings seen on the market since a day.</summary>
public sealed class ListJobPostings(IJobPostingRepository postings)
{
    /// <summary>
    /// Returns the postings first seen on or after the day, in the order the repository gives them; pass
    /// <see cref="DateOnly.MinValue"/> for all of them.
    /// </summary>
    /// <example><code>var lastMonth = await listJobPostings.ExecuteAsync(new DateOnly(2026, 11, 9), ct);</code></example>
    public Task<IReadOnlyList<JobPosting>> ExecuteAsync(DateOnly since, CancellationToken cancellationToken)
    {
        return postings.ListSeenSinceAsync(since, cancellationToken);
    }
}
