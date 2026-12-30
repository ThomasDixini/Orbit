using System.Text.Json;
using System.Text.Json.Serialization;
using Orbit.Api.Application.Posts;
using Orbit.Api.Domain.Posts;

namespace Orbit.Api.Infrastructure.Claude;

/// <summary>Writes posts and suggests subjects with Claude, from the instructions kept in <c>Prompts</c>.</summary>
public sealed class ClaudePostWriter(IClaude claude) : IPostWriter
{
    private static readonly ClaudeTool WebSearch = new("WebSearch", "WebSearch");
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase, allowIntegerValues: false) },
        RespectNullableAnnotations = true,
        RespectRequiredConstructorParameters = true,
    };

    public async Task<PostDrafts> WriteAsync(PostBrief brief, CancellationToken cancellationToken)
    {
        var material = new
        {
            brief.Subject,
            brief.Style,
            brief.Source,
            Link = brief.Link?.Address.AbsoluteUri ?? "",
            brief.Author.Facts,
            brief.Author.NeverMention,
            brief.Author.RecentPosts,
        };
        // The one page it may open is the news item's, and only on its own site.
        var page = brief.Link is null ? null : new ClaudeTool("WebFetch", $"WebFetch(domain:{brief.Link.Host})");
        var answer = await AskAsync<DraftsAnswer>("write-post", material, page, cancellationToken);
        return new PostDrafts(answer.Versions, answer.Questions);
    }

    public async Task<IReadOnlyList<PostIdea>> SuggestAsync(
        PostAuthor author, DateOnly today, CancellationToken cancellationToken)
    {
        var material = new { Today = today, author.Facts, author.NeverMention, author.RecentPosts };
        var answer = await AskAsync<IdeasAnswer>("suggest-ideas", material, WebSearch, cancellationToken);
        return answer.Ideas.Select(idea => idea.ToIdea()).ToArray();
    }

    private async Task<T> AskAsync<T>(string prompt, object material, ClaudeTool? tool, CancellationToken cancellationToken)
    {
        var question = new ClaudeQuestion(
            Prompt($"{prompt}.txt"), JsonSerializer.Serialize(material, Json), Prompt($"{prompt}.schema.json"), tool);
        var answer = await claude.AskAsync(question, cancellationToken);
        try
        {
            return answer.Deserialize<T>(Json)!;
        }
        catch (JsonException error)
        {
            throw new PostWriterException(
                PostWriterProblem.Failed, $"Expected an answer shaped as {prompt}.schema.json, received another: {error.Message}", error);
        }
    }

    private static string Prompt(string fileName)
    {
        using var file = typeof(ClaudePostWriter).Assembly.GetManifestResourceStream(fileName)
            ?? throw new InvalidOperationException($"Expected the prompt \"{fileName}\" inside the assembly, found none");
        using var reader = new StreamReader(file);
        return reader.ReadToEnd();
    }

    private sealed record DraftsAnswer(IReadOnlyList<PostDraft> Versions, IReadOnlyList<string> Questions);

    private sealed record IdeasAnswer(IReadOnlyList<IdeaAnswer> Ideas);

    private sealed record IdeaAnswer(string Subject, string Why, PostStyle Style, string Link)
    {
        public PostIdea ToIdea() => new(Subject, Why, Style, SourceLink.Find(Link));
    }
}
