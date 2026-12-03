using Orbit.Api.Application.Jobs;
using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Tests.Fakes;

/// <summary>Job storage kept in a list, for use case tests; it counts saves so specs can tell a skipped one.</summary>
internal sealed class InMemoryJobApplicationRepository : IJobApplicationRepository
{
    private readonly List<JobApplication> _jobs = [];

    public int SaveCount { get; private set; }

    public Task<JobApplication?> FindAsync(string id, CancellationToken ct)
    {
        return Task.FromResult(_jobs.Find(job => job.Id == id));
    }

    public Task<IReadOnlyList<JobApplication>> ListAsync(CancellationToken ct)
    {
        var ordered = _jobs.OrderByDescending(job => job.UpdatedAt).ThenBy(job => job.Id, StringComparer.Ordinal);
        return Task.FromResult<IReadOnlyList<JobApplication>>(ordered.ToList());
    }

    public Task SaveAsync(JobApplication job, CancellationToken ct)
    {
        SaveCount++;
        var index = _jobs.FindIndex(stored => stored.Id == job.Id);
        if (index < 0) _jobs.Add(job);
        else _jobs[index] = job;
        return Task.CompletedTask;
    }

    public Task DeleteAsync(string id, CancellationToken ct)
    {
        _jobs.RemoveAll(job => job.Id == id);
        return Task.CompletedTask;
    }
}
