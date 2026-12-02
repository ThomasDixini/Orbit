using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Application.Jobs;

/// <summary>Adds a skill to the ones the user has; adding it again keeps one skill.</summary>
public sealed class AddOwnedSkill(IOwnedSkillRepository skills)
{
    /// <summary>
    /// Validates the name and stores the skill; a skill with the same key in another case is replaced.
    /// </summary>
    /// <example><code>var skill = await addOwnedSkill.ExecuteAsync("C#", ct);</code></example>
    public async Task<OwnedSkill> ExecuteAsync(string name, CancellationToken cancellationToken)
    {
        var skill = OwnedSkill.Create(name);
        await skills.AddAsync(skill, cancellationToken);
        return skill;
    }
}
