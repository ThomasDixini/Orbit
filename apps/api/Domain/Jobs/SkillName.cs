using System.Text.RegularExpressions;

namespace Orbit.Api.Domain.Jobs;

/// <summary>
/// Validates skill names and gives the key that identifies a skill whatever its spelling.
/// </summary>
public static partial class SkillName
{
    public const int MaxLength = 40;

    /// <summary>
    /// Returns the name trimmed, with inner whitespace collapsed to one space; throws when it is blank or
    /// longer than 40 characters.
    /// </summary>
    /// <example><code>SkillName.Require("  Domain   Driven Design "); // "Domain Driven Design"</code></example>
    public static string Require(string name)
    {
        var collapsed = WhitespaceRun().Replace(name.Trim(), " ");
        return RequiredText.Require(collapsed, MaxLength, "skill name");
    }

    /// <summary>
    /// The identity of a skill: its valid name in lower case, so "C#" and " c# " are the same skill.
    /// </summary>
    /// <example><code>SkillName.KeyOf(" C# "); // "c#"</code></example>
    public static string KeyOf(string name) => Require(name).ToLowerInvariant();

    [GeneratedRegex(@"\s+")]
    private static partial Regex WhitespaceRun();
}
