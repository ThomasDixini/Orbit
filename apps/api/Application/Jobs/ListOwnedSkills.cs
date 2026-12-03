using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Application.Jobs;

/// <summary>Lists the skills the user has.</summary>
public sealed class ListOwnedSkills(IOwnedSkillRepository skills)
{
    /// <summary>
    /// Returns all owned skills in the order the repository gives them.
    /// </summary>
    /// <example><code>var all = await listOwnedSkills.ExecuteAsync(ct);</code></example>
    public Task<IReadOnlyList<OwnedSkill>> ExecuteAsync(CancellationToken cancellationToken)
    {
        return skills.ListAsync(cancellationToken);
    }
}
