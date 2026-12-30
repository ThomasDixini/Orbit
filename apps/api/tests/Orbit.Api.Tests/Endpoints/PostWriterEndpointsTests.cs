using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Orbit.Api.Application.Posts;
using Orbit.Api.Domain.Posts;
using Orbit.Api.Tests.Fakes;
using Shouldly;

namespace Orbit.Api.Tests.Endpoints;

public sealed class PostWriterEndpointsTests : IDisposable
{
    private static readonly object Author = new { facts = "Backend developer.", neverMention = new[] { "Acme" }, recentPosts = Array.Empty<string>() };
    private static readonly object Brief = new { subject = "A deadlock", style = "behindTheScenes", author = Author };

    private readonly ApiFactory _factory = new();
    private readonly WebApplicationFactory<Program> _withWriter;
    private readonly FakePostWriter _writer = new();

    public PostWriterEndpointsTests()
    {
        _withWriter = _factory.WithWebHostBuilder(
            builder => builder.ConfigureServices(services => services.AddSingleton<IPostWriter>(_writer)));
    }

    public void Dispose()
    {
        _withWriter.Dispose();
        _factory.Dispose();
    }

    // What the extension sends: a personal access token the user created in Orbit.
    private async Task<HttpClient> ExtensionClientAsync()
    {
        var created = await _factory.CreateClient().PostAsJsonAsync("/access-tokens", new { name = "Extension" });
        var token = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString();
        var client = _withWriter.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    private static async Task<(string Name, JsonElement Data)> LastEventAsync(HttpResponseMessage response)
    {
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        response.Content.Headers.ContentType!.MediaType.ShouldBe("text/event-stream");
        var last = (await response.Content.ReadAsStringAsync()).Trim().Split("\n\n")[^1].Split('\n');
        return (last[0]["event: ".Length..], JsonDocument.Parse(last[1]["data: ".Length..]).RootElement);
    }

    [Fact]
    public async Task PostDrafts_AnswersTheVersionsToAnAccessToken()
    {
        var client = await ExtensionClientAsync();

        var (name, drafts) = await LastEventAsync(await client.PostAsJsonAsync("/post-drafts", Brief));

        name.ShouldBe("done");
        var version = drafts.GetProperty("versions")[0];
        version.GetProperty("text").GetString().ShouldBe("Num sistema que mantenho");
        version.GetProperty("card").GetProperty("points").GetArrayLength().ShouldBe(2);
        drafts.GetProperty("questions")[0].GetString().ShouldBe("Qual foi a causa?");
        _writer.Asked!.Style.ShouldBe(PostStyle.BehindTheScenes);
    }

    [Fact]
    public async Task PostDrafts_SaysWhyNothingWasWritten()
    {
        _writer.Problem = PostWriterProblem.SignedOut;
        var client = await ExtensionClientAsync();

        var (name, failure) = await LastEventAsync(await client.PostAsJsonAsync("/post-drafts", Brief));

        name.ShouldBe("failed");
        failure.GetProperty("problem").GetString().ShouldBe("signedOut");
    }

    [Fact]
    public async Task PostDrafts_RefusesABriefThatBreaksARuleBeforeWriting()
    {
        var client = await ExtensionClientAsync();

        var response = await client.PostAsJsonAsync(
            "/post-drafts", new { subject = "Redis", style = "news", author = Author, link = "https://localhost/api" });

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        _writer.Asked.ShouldBeNull();
    }

    [Fact]
    public async Task PostIdeas_AnswersTheSubjectsWithTheirPages()
    {
        var client = await ExtensionClientAsync();

        var (name, answer) = await LastEventAsync(await client.PostAsJsonAsync("/post-ideas", Author));

        name.ShouldBe("done");
        var idea = answer.GetProperty("ideas")[0];
        idea.GetProperty("style").GetString().ShouldBe("news");
        idea.GetProperty("link").GetString().ShouldBe("https://redis.io/blog");
    }

    [Fact]
    public async Task PostDrafts_WritesOnlyAFewAtOnce()
    {
        var finished = new TaskCompletionSource();
        _writer.Finished = finished.Task;
        var client = await ExtensionClientAsync();
        var request = () => new HttpRequestMessage(HttpMethod.Post, "/post-drafts") { Content = JsonContent.Create(Brief) };
        var first = await client.SendAsync(request(), HttpCompletionOption.ResponseHeadersRead);
        var second = await client.SendAsync(request(), HttpCompletionOption.ResponseHeadersRead);

        var third = await client.SendAsync(request(), HttpCompletionOption.ResponseHeadersRead);

        third.StatusCode.ShouldBe(HttpStatusCode.TooManyRequests);
        finished.SetResult();
        (await LastEventAsync(first)).Name.ShouldBe("done");
        (await LastEventAsync(second)).Name.ShouldBe("done");
    }

    [Theory]
    [InlineData("/post-drafts")]
    [InlineData("/post-ideas")]
    public async Task Post_NeedsAToken(string route)
    {
        var response = await _factory.CreateAnonymousClient().PostAsJsonAsync(route, Brief);

        response.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }
}
