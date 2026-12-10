using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Shouldly;

namespace Orbit.Api.Tests.Endpoints;

public sealed class AccessTokenEndpointsTests : IDisposable
{
    private readonly ApiFactory _factory = new();
    private readonly HttpClient _client;

    public AccessTokenEndpointsTests()
    {
        _client = _factory.CreateClient();
    }

    public void Dispose() => _factory.Dispose();

    private static object JobBody() =>
        new
        {
            title = "Backend dev",
            company = "Acme",
            source = "linkedIn",
            workMode = "remote",
            url = "https://www.linkedin.com/jobs/view/4100000001",
            notes = "",
            requirements = new[] { new { name = "C#", level = "required" } },
            initialStatus = "saved",
            on = "2026-11-03",
        };

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response)
    {
        using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return document.RootElement.Clone();
    }

    private async Task<JsonElement> CreateTokenAsync(string name = "OpenBot")
    {
        var response = await _client.PostAsJsonAsync("/access-tokens", new { name });
        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        return await ReadAsync(response);
    }

    private HttpClient ClientWithToken(string token)
    {
        var client = _factory.CreateAnonymousClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    private async Task<HttpClient> AgentClientAsync() =>
        ClientWithToken((await CreateTokenAsync()).GetProperty("token").GetString()!);

    [Fact]
    public async Task Post_ReturnsTheTokenSecretOnce()
    {
        var created = await CreateTokenAsync(" OpenBot ");

        created.GetProperty("name").GetString().ShouldBe("OpenBot");
        created.GetProperty("token").GetString().ShouldStartWith("orbit_pat_");
    }

    [Fact]
    public async Task Get_ListsTheTokensWithoutTheirSecrets()
    {
        await CreateTokenAsync();

        var listed = (await ReadAsync(await _client.GetAsync("/access-tokens"))).EnumerateArray().Single();

        listed.GetProperty("name").GetString().ShouldBe("OpenBot");
        listed.TryGetProperty("token", out _).ShouldBeFalse();
    }

    [Fact]
    public async Task Post_ABlankNameIsBadRequest()
    {
        var response = await _client.PostAsJsonAsync("/access-tokens", new { name = " " });

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task AToken_SavesAndListsJobsOfItsOwner()
    {
        var agent = await AgentClientAsync();

        var saved = await agent.PutAsJsonAsync("/jobs/li-4100000001", JobBody());

        saved.StatusCode.ShouldBe(HttpStatusCode.OK);
        var titles = (await ReadAsync(await _client.GetAsync("/jobs"))).EnumerateArray()
            .Select(job => job.GetProperty("title").GetString());
        titles.ShouldBe(["Backend dev"]);
    }

    [Fact]
    public async Task AToken_MovesAJobAndReadsTheOwnedSkills()
    {
        var agent = await AgentClientAsync();
        await agent.PutAsJsonAsync("/jobs/li-1", JobBody());

        var moved = await agent.PostAsJsonAsync("/jobs/li-1/moves", new { status = "applied", on = "2026-11-04" });
        var skills = await agent.GetAsync("/owned-skills");

        (moved.StatusCode, skills.StatusCode).ShouldBe((HttpStatusCode.OK, HttpStatusCode.OK));
    }

    [Fact]
    public async Task AToken_SavesAndListsJobPostings()
    {
        var agent = await AgentClientAsync();
        var posting = new
        {
            title = "Backend dev",
            company = "Acme",
            source = "linkedIn",
            workMode = "remote",
            country = "BR",
            language = "pt",
            requirements = Array.Empty<object>(),
            seenOn = "2026-11-03",
        };

        var saved = await agent.PutAsJsonAsync("/job-postings/li-1", posting);
        var listed = await agent.GetAsync("/job-postings?since=2026-11-01");

        (saved.StatusCode, listed.StatusCode).ShouldBe((HttpStatusCode.OK, HttpStatusCode.OK));
    }

    [Fact]
    public async Task AToken_CannotDeleteAJobPosting()
    {
        var agent = await AgentClientAsync();

        var deleted = await agent.DeleteAsync("/job-postings/li-1");

        deleted.StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task AToken_IsForbiddenOutsideTheJobTracker()
    {
        var agent = await AgentClientAsync();

        var responses = new[]
        {
            await agent.GetAsync("/tasks"),
            await agent.GetAsync("/accounts"),
            await agent.GetAsync("/backup"),
            await agent.PutAsJsonAsync("/owned-skills", new { name = "C#" }),
            await agent.GetAsync("/access-tokens"),
            await agent.PostAsJsonAsync("/access-tokens", new { name = "another" }),
        };

        responses.Select(response => response.StatusCode).ShouldAllBe(code => code == HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Delete_RevokesTheTokenSoItIsRejected()
    {
        var created = await CreateTokenAsync();
        var agent = ClientWithToken(created.GetProperty("token").GetString()!);

        var revoked = await _client.DeleteAsync($"/access-tokens/{created.GetProperty("id").GetString()}");

        revoked.StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await agent.GetAsync("/jobs")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Delete_AnUnknownTokenIsNotFound()
    {
        var response = await _client.DeleteAsync("/access-tokens/missing");

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task AnUnknownToken_IsRejected()
    {
        var stranger = ClientWithToken("orbit_pat_not-a-real-token");

        (await stranger.GetAsync("/jobs")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task AnotherUser_NeitherSeesNorRevokesMyTokens()
    {
        var created = await CreateTokenAsync();
        var other = _factory.CreateClientFor("bia@test.local");

        var listed = await ReadAsync(await other.GetAsync("/access-tokens"));
        var revoked = await other.DeleteAsync($"/access-tokens/{created.GetProperty("id").GetString()}");

        (listed.GetArrayLength(), revoked.StatusCode).ShouldBe((0, HttpStatusCode.NotFound));
    }

    [Fact]
    public async Task AToken_OnlySeesTheJobsOfItsOwner()
    {
        var other = _factory.CreateClientFor("bia@test.local");
        await other.PutAsJsonAsync("/jobs/li-9", JobBody());
        var agent = await AgentClientAsync();

        var jobs = await ReadAsync(await agent.GetAsync("/jobs"));

        jobs.GetArrayLength().ShouldBe(0);
    }

    [Fact]
    public async Task EveryRoute_RejectsARequestWithoutAToken()
    {
        var anonymous = _factory.CreateAnonymousClient();

        var responses = new[]
        {
            await anonymous.GetAsync("/access-tokens"),
            await anonymous.PostAsJsonAsync("/access-tokens", new { name = "OpenBot" }),
            await anonymous.DeleteAsync("/access-tokens/t1"),
        };

        responses.Select(response => response.StatusCode).ShouldAllBe(code => code == HttpStatusCode.Unauthorized);
    }
}
