using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Shouldly;

namespace Orbit.Api.Tests.Endpoints;

public sealed class OwnedSkillEndpointsTests : IDisposable
{
    private readonly ApiFactory _factory = new();
    private readonly HttpClient _client;

    public OwnedSkillEndpointsTests()
    {
        _client = _factory.CreateClient();
    }

    public void Dispose() => _factory.Dispose();

    private Task<HttpResponseMessage> PutAsync(string name) => _client.PutAsJsonAsync("/owned-skills", new { name });

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response)
    {
        using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return document.RootElement.Clone();
    }

    private static string[] NamesOf(JsonElement list) =>
        list.EnumerateArray().Select(item => item.GetProperty("name").GetString()!).ToArray();

    [Fact]
    public async Task Put_ReturnsTheSkillWithItsKey()
    {
        var response = await PutAsync("  C#  ");

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var skill = await ReadAsync(response);
        (skill.GetProperty("name").GetString(), skill.GetProperty("key").GetString()).ShouldBe(("C#", "c#"));
    }

    [Fact]
    public async Task Put_TwiceWithDifferentCaseKeepsOneSkill()
    {
        await PutAsync("docker");
        await PutAsync("Docker");

        NamesOf(await ReadAsync(await _client.GetAsync("/owned-skills"))).ShouldBe(["Docker"]);
    }

    [Fact]
    public async Task Get_ListsSkillsOrderedByName()
    {
        await PutAsync("docker");
        await PutAsync("C#");

        NamesOf(await ReadAsync(await _client.GetAsync("/owned-skills"))).ShouldBe(["C#", "docker"]);
    }

    [Fact]
    public async Task Delete_RemovesASkillWhoseNameIsSentInTheQueryString()
    {
        await PutAsync("C#");

        var response = await _client.DeleteAsync($"/owned-skills?name={Uri.EscapeDataString("c#")}");

        response.StatusCode.ShouldBe(HttpStatusCode.NoContent);
        NamesOf(await ReadAsync(await _client.GetAsync("/owned-skills"))).ShouldBeEmpty();
    }

    [Fact]
    public async Task Delete_UnknownSkillReturnsNoContent()
    {
        var response = await _client.DeleteAsync("/owned-skills?name=Go");

        response.StatusCode.ShouldBe(HttpStatusCode.NoContent);
    }

    [Fact]
    public async Task Put_ABlankNameIsBadRequest()
    {
        var response = await PutAsync("   ");

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Get_AnotherUserDoesNotSeeMySkills()
    {
        await PutAsync("C#");
        var other = _factory.CreateClientFor("bia@test.local");

        NamesOf(await ReadAsync(await other.GetAsync("/owned-skills"))).ShouldBeEmpty();
    }

    [Fact]
    public async Task EveryRoute_RejectsARequestWithoutAToken()
    {
        var anonymous = _factory.CreateAnonymousClient();

        var responses = new[]
        {
            await anonymous.GetAsync("/owned-skills"),
            await anonymous.PutAsJsonAsync("/owned-skills", new { name = "C#" }),
            await anonymous.DeleteAsync("/owned-skills?name=C%23"),
        };

        responses.Select(response => response.StatusCode).ShouldAllBe(code => code == HttpStatusCode.Unauthorized);
    }
}
