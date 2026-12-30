namespace Orbit.Api.Domain.Posts;

/// <summary>A subject worth a post, why people would stop to read it and, for a news item, where it comes from.</summary>
public sealed record PostIdea(string Subject, string Why, PostStyle Style, SourceLink? Link)
{
    /// <summary>Whether this author could use it: news needs a page to check, and no name they avoid may show up.</summary>
    /// <example><code>ideas.Where(idea => idea.IsFitFor(author));</code></example>
    public bool IsFitFor(PostAuthor author) =>
        Subject.Length is > 0 and <= PostBrief.MaxSubjectLength && (Style != PostStyle.News || Link is not null)
        && !author.Forbids(Subject);
}
