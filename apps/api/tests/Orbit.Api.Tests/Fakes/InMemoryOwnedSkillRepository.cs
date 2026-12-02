using Orbit.Api.Application.Jobs;
using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Tests.Fakes;

/// <summary>Owned skill storage kept in a list, for use case tests.</summary>
internal sealed class InMemoryOwnedSkillRepository : IOwnedSkillRepository
{
    private readonly List<OwnedSkill> _skills = [];

    public Task<IReadOnlyList<OwnedSkill>> ListAsync(CancellationToken ct)
    {
        var ordered = _skills.OrderBy(skill => skill.Name, StringComparer.OrdinalIgnoreCase);
        return Task.FromResult<IReadOnlyList<OwnedSkill>>(ordered.ToList());
    }

    public Task AddAsync(OwnedSkill skill, CancellationToken ct)
    {
        _skills.RemoveAll(stored => stored.Key == skill.Key);
        _skills.Add(skill);
        return Task.CompletedTask;
    }

    public Task RemoveAsync(string key, CancellationToken ct)
    {
        _skills.RemoveAll(skill => skill.Key == key);
        return Task.CompletedTask;
    }
}
