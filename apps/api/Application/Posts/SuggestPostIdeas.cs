using Orbit.Api.Domain.Posts;

namespace Orbit.Api.Application.Posts;

/// <summary>Finds subjects for the author's next post, up to the user's day today.</summary>
public sealed class SuggestPostIdeas(IPostWriter writer, TimeProvider time)
{
    /// <summary>The usable ideas; throws <see cref="PostWriterException"/> when there is none.</summary>
    /// <example><code>var ideas = await suggestPostIdeas.ExecuteAsync(author, cancellationToken);</code></example>
    public async Task<IReadOnlyList<PostIdea>> ExecuteAsync(PostAuthor author, CancellationToken cancellationToken)
    {
        var today = DateOnly.FromDateTime(time.GetLocalNow().DateTime);
        var suggested = await writer.SuggestAsync(author, today, cancellationToken);
        var ideas = suggested.Where(idea => idea.IsFitFor(author)).ToArray();
        if (ideas.Length > 0) return ideas;
        throw new PostWriterException(
            PostWriterProblem.NothingUsable,
            $"Expected an idea with a source and without the names to avoid, received {suggested.Count} that are not");
    }
}
