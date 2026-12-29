using Orbit.Api.Domain.Posts;

namespace Orbit.Api.Application.Posts;

/// <summary>Has the versions of a post written and keeps the ones the author could publish.</summary>
public sealed class WritePostDrafts(IPostWriter writer)
{
    /// <summary>The usable versions; throws <see cref="PostWriterException"/> when there is none.</summary>
    /// <example><code>var drafts = await writePostDrafts.ExecuteAsync(brief, cancellationToken);</code></example>
    public async Task<PostDrafts> ExecuteAsync(PostBrief brief, CancellationToken cancellationToken)
    {
        var written = await writer.WriteAsync(brief, cancellationToken);
        var versions = written.Versions.Select(draft => draft.Tidied()).Where(draft => draft.IsFitFor(brief.Author)).ToArray();
        if (versions.Length > 0) return written with { Versions = versions };
        throw new PostWriterException(
            PostWriterProblem.NothingUsable,
            $"Expected a version of 1-{PostDraft.MaxLength} characters without the names to avoid, received {written.Versions.Count} that are not");
    }
}
