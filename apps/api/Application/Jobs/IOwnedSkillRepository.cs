using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Application.Jobs;

/// <summary>Storage port for the skills the user has.</summary>
public interface IOwnedSkillRepository
{
    /// <summary>Every skill, ordered by name ignoring case.</summary>
    Task<IReadOnlyList<OwnedSkill>> ListAsync(CancellationToken ct);

    /// <summary>Adds the skill; one with the same key is replaced, so the latest spelling wins.</summary>
    Task AddAsync(OwnedSkill skill, CancellationToken ct);

    /// <summary>Removes the skill with this key; an unknown key is ignored.</summary>
    Task RemoveAsync(string key, CancellationToken ct);
}
