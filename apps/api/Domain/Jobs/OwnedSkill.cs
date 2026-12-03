namespace Orbit.Api.Domain.Jobs;

/// <summary>A skill the user has; being in the catalog is what "owned" means.</summary>
public sealed class OwnedSkill
{
    public string Name { get; }
    public string Key { get; }

    private OwnedSkill(string name, string key)
    {
        Name = name;
        Key = key;
    }

    /// <summary>Builds an owned skill from a valid skill name.</summary>
    /// <example><code>OwnedSkill.Create(" C# ").Key; // "c#"</code></example>
    public static OwnedSkill Create(string name)
    {
        var validName = SkillName.Require(name);
        return new OwnedSkill(validName, validName.ToLowerInvariant());
    }

    /// <summary>Rebuilds a stored skill as it was saved, without today's rules.</summary>
    /// <example><code>OwnedSkill.Restore("C#");</code></example>
    internal static OwnedSkill Restore(string name) => new(name, name.ToLowerInvariant());
}
