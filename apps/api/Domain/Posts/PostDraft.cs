using System.Text.RegularExpressions;

namespace Orbit.Api.Domain.Posts;

/// <summary>The few words of the image that goes with a post.</summary>
public sealed record PostCard(string Title, IReadOnlyList<string> Points);

/// <summary>One version of a post: what sets it apart from the others, its text and the words of its image.</summary>
public sealed partial record PostDraft(string Angle, string Text, PostCard Card)
{
    /// <summary>LinkedIn takes no longer post.</summary>
    public const int MaxLength = 3000;

    /// <summary>
    /// The same version without the long dashes that give away a machine's writing; a comma does their work.
    /// </summary>
    /// <example><code>new PostDraft("", "It works — mostly", card).Tidied().Text; // "It works, mostly"</code></example>
    public PostDraft Tidied() => new(
        Angle.Trim(), WithoutDashes(Text), new PostCard(WithoutDashes(Card.Title), Card.Points.Select(WithoutDashes).ToArray()));

    /// <summary>Whether this author could publish it: it fits LinkedIn and holds no name they avoid.</summary>
    /// <example><code>if (draft.IsFitFor(brief.Author)) versions.Add(draft);</code></example>
    public bool IsFitFor(PostAuthor author) =>
        Text.Length is > 0 and <= MaxLength && !author.Forbids(string.Join('\n', [Text, Card.Title, .. Card.Points]));

    private static string WithoutDashes(string text) => DashBetweenWords().Replace(text.Trim(), ", ");

    // A dash that opens a line marks an item, and one between two numbers a range: both stay.
    [GeneratedRegex(@"(?<=\S)[ \t]+[—–][ \t]+|(?<=\p{L})—(?=\p{L})", RegexOptions.None, 1000)]
    private static partial Regex DashBetweenWords();
}

/// <summary>The versions to choose from, and what the author could tell to make them better.</summary>
public sealed record PostDrafts(IReadOnlyList<PostDraft> Versions, IReadOnlyList<string> Questions);
