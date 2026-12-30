using Orbit.Api.Domain.Posts;

namespace Orbit.Api.Application.Posts;

/// <summary>Port to whoever writes: turns a brief into versions of a post, and an author into subjects for one.</summary>
public interface IPostWriter
{
    /// <summary>Writes a few versions; throws <see cref="PostWriterException"/> when it cannot.</summary>
    Task<PostDrafts> WriteAsync(PostBrief brief, CancellationToken cancellationToken);

    /// <summary>Suggests subjects from the news up to this day and from what the author lived.</summary>
    Task<IReadOnlyList<PostIdea>> SuggestAsync(PostAuthor author, DateOnly today, CancellationToken cancellationToken);
}

/// <summary>Why nothing was written, so the caller can tell the user what to do about it.</summary>
public enum PostWriterProblem
{
    NotInstalled,
    SignedOut,
    TookTooLong,
    NothingUsable,
    Failed,
}

/// <summary>Raised when the writer gives nothing to publish.</summary>
/// <example><code>throw new PostWriterException(PostWriterProblem.TookTooLong, "No answer within 3 minutes");</code></example>
public sealed class PostWriterException(PostWriterProblem problem, string message, Exception? cause = null)
    : Exception(message, cause)
{
    public PostWriterProblem Problem { get; } = problem;
}
