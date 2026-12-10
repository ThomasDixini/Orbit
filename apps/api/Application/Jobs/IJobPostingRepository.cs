using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Application.Jobs;

/// <summary>Storage port for the job postings seen on the market.</summary>
public interface IJobPostingRepository
{
    /// <summary>The posting with this id, or null when there is none.</summary>
    Task<JobPosting?> FindAsync(string id, CancellationToken ct);

    /// <summary>The postings first seen on or after the day, most recently seen first, then by id.</summary>
    Task<IReadOnlyList<JobPosting>> ListSeenSinceAsync(DateOnly since, CancellationToken ct);

    /// <summary>Inserts the posting or replaces the stored one with the same id, with its requirements, all or nothing.</summary>
    Task SaveAsync(JobPosting posting, CancellationToken ct);

    /// <summary>Removes the posting and its requirements; an unknown id is ignored.</summary>
    Task DeleteAsync(string id, CancellationToken ct);
}
