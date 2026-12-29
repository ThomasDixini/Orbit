namespace Orbit.Api.Domain.Posts;

/// <summary>
/// What the author asks for: the subject in their words and the style, with the post they are reacting to or the
/// page of the news when there is one.
/// </summary>
public sealed class PostBrief
{
    public const int MaxSubjectLength = 2000;
    public const int MaxSourceLength = 8000;

    private PostBrief(string subject, PostStyle style, string source, SourceLink? link, PostAuthor author)
    {
        Subject = subject;
        Style = style;
        Source = source;
        Link = link;
        Author = author;
    }

    public string Subject { get; }

    public PostStyle Style { get; }

    /// <summary>The text of the post the author is reacting to; empty when there is none.</summary>
    public string Source { get; }

    public SourceLink? Link { get; }

    public PostAuthor Author { get; }

    /// <summary>Checks the subject, the source and the link; an empty link means none.</summary>
    /// <example><code>PostBrief.Create("Lost 2h to a deadlock", PostStyle.BehindTheScenes, "", "", author);</code></example>
    public static PostBrief Create(string subject, PostStyle style, string source, string link, PostAuthor author)
    {
        if (source.Length > MaxSourceLength)
        {
            throw new DomainRuleException(
                $"Expected the source text to have at most {MaxSourceLength} characters, received {source.Length}");
        }
        var page = string.IsNullOrWhiteSpace(link) ? null : SourceLink.Create(link);
        return new PostBrief(
            RequiredText.Require(subject, MaxSubjectLength, "subject of the post"), style, source.Trim(), page, author);
    }
}
