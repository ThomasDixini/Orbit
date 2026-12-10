using Orbit.Api.Application.Jobs;
using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Tests.Fakes;

/// <summary>Posting storage kept in a list, for use case tests.</summary>
internal sealed class InMemoryJobPostingRepository : IJobPostingRepository
{
    private readonly List<JobPosting> _postings = [];

    public Task<JobPosting?> FindAsync(string id, CancellationToken ct)
    {
        return Task.FromResult(_postings.Find(posting => posting.Id == id));
    }

    public Task<IReadOnlyList<JobPosting>> ListSeenSinceAsync(DateOnly since, CancellationToken ct)
    {
        var seen = _postings
            .Where(posting => posting.SeenOn >= since)
            .OrderByDescending(posting => posting.SeenOn)
            .ThenBy(posting => posting.Id, StringComparer.Ordinal);
        return Task.FromResult<IReadOnlyList<JobPosting>>(seen.ToList());
    }

    public Task SaveAsync(JobPosting posting, CancellationToken ct)
    {
        var index = _postings.FindIndex(stored => stored.Id == posting.Id);
        if (index < 0) _postings.Add(posting);
        else _postings[index] = posting;
        return Task.CompletedTask;
    }

    public Task DeleteAsync(string id, CancellationToken ct)
    {
        _postings.RemoveAll(posting => posting.Id == id);
        return Task.CompletedTask;
    }
}
