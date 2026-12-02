using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Application.Jobs;

/// <summary>Removes a skill from the ones the user has; removing one already gone succeeds.</summary>
public sealed class RemoveOwnedSkill(IOwnedSkillRepository skills)
{
    /// <summary>
    /// Removes the skill whatever the spelling of its name.
    /// </summary>
    /// <example><code>await removeOwnedSkill.ExecuteAsync(" c# ", ct);</code></example>
    public Task ExecuteAsync(string name, CancellationToken cancellationToken)
    {
        return skills.RemoveAsync(SkillName.KeyOf(name), cancellationToken);
    }
}
