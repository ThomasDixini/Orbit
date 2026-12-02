using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Application.Jobs;

/// <summary>Storage port for the user's job applications.</summary>
public interface IJobApplicationRepository
{
    /// <summary>The job with this id, or null when there is none.</summary>
    Task<JobApplication?> FindAsync(string id, CancellationToken ct);

    /// <summary>Every job, most recently updated first, then by id.</summary>
    Task<IReadOnlyList<JobApplication>> ListAsync(CancellationToken ct);

    /// <summary>
    /// Inserts the job or replaces the stored one with the same id, with its requirements and status
    /// history, all or nothing.
    /// </summary>
    Task SaveAsync(JobApplication job, CancellationToken ct);

    /// <summary>Removes the job and its requirements and history; an unknown id is ignored.</summary>
    Task DeleteAsync(string id, CancellationToken ct);
}
