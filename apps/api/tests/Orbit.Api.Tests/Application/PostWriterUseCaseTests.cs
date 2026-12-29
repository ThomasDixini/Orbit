using Orbit.Api.Application.Posts;
using Orbit.Api.Domain.Posts;
using Orbit.Api.Tests.Fakes;
using Shouldly;

namespace Orbit.Api.Tests.Application;

public sealed class PostWriterUseCaseTests
{
    private static readonly PostAuthor Author = PostAuthor.Create("Backend developer.", ["Acme"], []);
    private static readonly PostBrief Brief = PostBrief.Create("A deadlock", PostStyle.BehindTheScenes, "", "", Author);
    private readonly FakePostWriter _writer = new();

    private static PostDraft Draft(string text) => new("", text, new PostCard("", []));

    [Fact]
    public async Task Write_KeepsTheUsableVersionsTidiedAndTheQuestions()
    {
        _writer.Versions.Clear();
        _writer.Versions.AddRange([Draft("Na Acme"), Draft("Travou — e daí?")]);

        var drafts = await new WritePostDrafts(_writer).ExecuteAsync(Brief, default);

        drafts.Versions.ShouldHaveSingleItem().Text.ShouldBe("Travou, e daí?");
        drafts.Questions.ShouldBe(["Qual foi a causa?"]);
    }

    [Fact]
    public async Task Write_FailsWhenNoVersionIsUsable()
    {
        _writer.Versions.Clear();
        _writer.Versions.Add(Draft("Na Acme"));

        var error = await Should.ThrowAsync<PostWriterException>(new WritePostDrafts(_writer).ExecuteAsync(Brief, default));

        error.Problem.ShouldBe(PostWriterProblem.NothingUsable);
    }

    [Fact]
    public async Task Suggest_LooksUpToTheUsersDayAndKeepsTheUsableIdeas()
    {
        _writer.Ideas.Add(new PostIdea("News without a page", "", PostStyle.News, null));
        var brasilia = TimeZoneInfo.CreateCustomTimeZone("BRT", TimeSpan.FromHours(-3), "BRT", "BRT");
        var lateAtNight = new FixedTimeProvider(DateTimeOffset.Parse("2026-12-30T01:00:00Z"), brasilia);

        var ideas = await new SuggestPostIdeas(_writer, lateAtNight).ExecuteAsync(Author, default);

        ideas.ShouldHaveSingleItem().Subject.ShouldBe("Redis");
        _writer.AskedOn.ShouldBe(new DateOnly(2026, 12, 29));
    }

    [Fact]
    public async Task Suggest_FailsWhenNoIdeaIsUsable()
    {
        _writer.Ideas.Clear();

        var error = await Should.ThrowAsync<PostWriterException>(
            new SuggestPostIdeas(_writer, TimeProvider.System).ExecuteAsync(Author, default));

        error.Problem.ShouldBe(PostWriterProblem.NothingUsable);
    }
}
