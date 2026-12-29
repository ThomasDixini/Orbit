using System.Text.Json;
using Orbit.Api.Application.Posts;
using Orbit.Api.Domain.Posts;
using Orbit.Api.Infrastructure.Claude;
using Shouldly;

namespace Orbit.Api.Tests.Infrastructure;

public sealed class ClaudePostWriterTests
{
    private static readonly PostAuthor Author = PostAuthor.Create("Backend developer.", ["Acme"], ["Deadlocks..."]);
    private readonly FakeClaude _claude = new();
    private readonly ClaudePostWriter _writer;

    public ClaudePostWriterTests()
    {
        _writer = new ClaudePostWriter(_claude);
    }

    private static PostBrief Brief(string link = "") => PostBrief.Create("A deadlock", PostStyle.BehindTheScenes, "", link, Author);

    [Fact]
    public async Task Write_SendsTheBriefAsMaterialAndReadsTheVersions()
    {
        _claude.Answer = """
            {"versions":[{"angle":"a","text":"b","card":{"title":"c","points":["d"]}}],"questions":["e?"]}
            """;

        var drafts = await _writer.WriteAsync(Brief(), default);

        var version = drafts.Versions.ShouldHaveSingleItem();
        (version.Angle, version.Text, version.Card.Title).ShouldBe(("a", "b", "c"));
        version.Card.Points.ShouldBe(["d"]);
        drafts.Questions.ShouldBe(["e?"]);
        var material = JsonDocument.Parse(_claude.Asked!.Material).RootElement;
        material.GetProperty("subject").GetString().ShouldBe("A deadlock");
        material.GetProperty("style").GetString().ShouldBe("behindTheScenes");
        material.GetProperty("facts").GetString().ShouldBe("Backend developer.");
        material.GetProperty("neverMention")[0].GetString().ShouldBe("Acme");
        material.GetProperty("recentPosts")[0].GetString().ShouldBe("Deadlocks...");
    }

    [Fact]
    public async Task Write_OpensOnlyThePageOfTheNews()
    {
        _claude.Answer = """{"versions":[],"questions":[]}""";

        await _writer.WriteAsync(Brief(), default);
        _claude.Asked!.Tool.ShouldBeNull();
        await _writer.WriteAsync(Brief("https://redis.io/blog"), default);

        _claude.Asked!.Tool.ShouldBe(new ClaudeTool("WebFetch", "WebFetch(domain:redis.io)"));
    }

    [Fact]
    public async Task Suggest_SearchesTheWebAndDropsALinkThatIsNotAPublicPage()
    {
        _claude.Answer = """
            {"ideas":[
              {"subject":"Redis","why":"w","style":"news","link":"https://redis.io/blog"},
              {"subject":"Race","why":"w","style":"list","link":""}]}
            """;

        var ideas = await _writer.SuggestAsync(Author, new DateOnly(2026, 12, 29), default);

        ideas.Select(idea => (idea.Subject, idea.Style, idea.Link?.Host))
            .ShouldBe([("Redis", PostStyle.News, "redis.io"), ("Race", PostStyle.List, null)]);
        _claude.Asked!.Tool.ShouldBe(new ClaudeTool("WebSearch", "WebSearch"));
        _claude.Asked.Material.ShouldContain("2026-12-29");
    }

    [Theory]
    [InlineData("{}")]
    [InlineData("""{"versions":null,"questions":[]}""")]
    public async Task Write_FailsOnAnAnswerOfAnotherShape(string answer)
    {
        _claude.Answer = answer;

        var error = await Should.ThrowAsync<PostWriterException>(_writer.WriteAsync(Brief(), default));

        error.Problem.ShouldBe(PostWriterProblem.Failed);
        error.Message.ShouldContain("write-post.schema.json");
    }

    [Fact]
    public async Task TheSchemasAreJson()
    {
        _claude.Answer = """{"versions":[],"questions":[]}""";

        await _writer.WriteAsync(Brief(), default);

        JsonDocument.Parse(_claude.Asked!.AnswerSchema).RootElement.GetProperty("type").GetString().ShouldBe("object");
        _claude.Asked.Instructions.ShouldContain("neverMention");
    }

    private sealed class FakeClaude : IClaude
    {
        public string Answer { get; set; } = "{}";

        public ClaudeQuestion? Asked { get; private set; }

        public Task<JsonElement> AskAsync(ClaudeQuestion question, CancellationToken cancellationToken)
        {
            Asked = question;
            using var document = JsonDocument.Parse(Answer);
            return Task.FromResult(document.RootElement.Clone());
        }
    }
}
