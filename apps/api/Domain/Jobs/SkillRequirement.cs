namespace Orbit.Api.Domain.Jobs;

/// <summary>A skill a job asks for, and how much it needs it.</summary>
public sealed class SkillRequirement
{
    public string Name { get; }
    public string Key { get; }
    public RequirementLevel Level { get; }

    private SkillRequirement(string name, string key, RequirementLevel level)
    {
        Name = name;
        Key = key;
        Level = level;
    }

    /// <summary>Builds a requirement with a valid skill name and a defined level.</summary>
    /// <example><code>SkillRequirement.Create(" C# ", RequirementLevel.Required).Key; // "c#"</code></example>
    public static SkillRequirement Create(string name, RequirementLevel level)
    {
        var validName = SkillName.Require(name);
        if (!Enum.IsDefined(level))
        {
            throw new DomainRuleException(
                $"Expected a requirement level of Required or Desired, received {(int)level}");
        }
        return new SkillRequirement(validName, validName.ToLowerInvariant(), level);
    }

    /// <summary>Rebuilds a stored requirement as it was saved, without today's rules.</summary>
    /// <example><code>SkillRequirement.Restore("C#", RequirementLevel.Desired).Key; // "c#"</code></example>
    internal static SkillRequirement Restore(string name, RequirementLevel level) =>
        new(name, name.ToLowerInvariant(), level);
}
