using Orbit.Api.Application.Posts;
using Orbit.Api.Domain.Posts;

namespace Orbit.Api.Tests.Fakes;

/// <summary>A writer that answers what the spec tells it to, or fails with the problem it is given.</summary>
internal sealed class FakePostWriter : IPostWriter
{
    public List<PostDraft> Versions { get; } = [new("the lock", "Num sistema que mantenho", new PostCard("Deadlock", ["um", "dois"]))];

    public List<PostIdea> Ideas { get; } =
        [new("Redis", "Segredos do CI", PostStyle.News, SourceLink.Create("https://redis.io/blog"))];

    public PostWriterProblem? Problem { get; set; }

    /// <summary>What a spec completes to let the writing end; done from the start unless it is replaced.</summary>
    public Task Finished { get; set; } = Task.CompletedTask;

    public PostBrief? Asked { get; private set; }

    public DateOnly? AskedOn { get; private set; }

    public async Task<PostDrafts> WriteAsync(PostBrief brief, CancellationToken cancellationToken)
    {
        Asked = brief;
        await Finished.WaitAsync(cancellationToken);
        ThrowProblem();
        return new PostDrafts(Versions, ["Qual foi a causa?"]);
    }

    public Task<IReadOnlyList<PostIdea>> SuggestAsync(
        PostAuthor author, DateOnly today, CancellationToken cancellationToken)
    {
        AskedOn = today;
        ThrowProblem();
        return Task.FromResult<IReadOnlyList<PostIdea>>(Ideas);
    }

    private void ThrowProblem()
    {
        if (Problem is { } problem) throw new PostWriterException(problem, "Expected an answer, received none");
    }
}
