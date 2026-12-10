using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Shouldly;

namespace Orbit.Api.Tests.Endpoints;

public sealed class JobPostingEndpointsTests : IDisposable
{
    private readonly ApiFactory _factory = new();
    private readonly HttpClient _client;

    public JobPostingEndpointsTests()
    {
        _client = _factory.CreateClient();
    }

    public void Dispose() => _factory.Dispose();

    private static object Body(string title = "Backend dev", string seenOn = "2026-12-01", object? salary = null) =>
        new
        {
            title,
            company = "Açme S.A.",
            source = "linkedIn",
            workMode = "remote",
            seniority = "senior",
            country = "us",
            language = "EN",
            url = "https://www.linkedin.com/jobs/view/4100000001/",
            summary = "Payments team",
            salary,
            requirements = new[] { new { name = "C#", level = "required" }, new { name = "Azure", level = "desired" } },
            seenOn,
        };

    private Task<HttpResponseMessage> PutAsync(string id, object body) =>
        _client.PutAsJsonAsync($"/job-postings/{id}", body);

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response)
    {
        using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return document.RootElement.Clone();
    }

    private async Task<string[]> ListedIdsAsync(string query = "")
    {
        var listed = await ReadAsync(await _client.GetAsync($"/job-postings{query}"));
        return listed.EnumerateArray().Select(posting => posting.GetProperty("id").GetString()!).ToArray();
    }

    [Fact]
    public async Task Put_CreatesThePostingAndEchoesEveryFieldWithCamelCaseEnums()
    {
        var salary = new { min = 120000, max = 150000, currency = "usd", period = "year" };

        var response = await PutAsync("li-4100000001", Body(salary: salary));

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var posting = await ReadAsync(response);
        (posting.GetProperty("id").GetString(), posting.GetProperty("source").GetString(),
            posting.GetProperty("workMode").GetString(), posting.GetProperty("seniority").GetString(),
            posting.GetProperty("country").GetString(), posting.GetProperty("language").GetString(),
            posting.GetProperty("summary").GetString(), posting.GetProperty("seenOn").GetString())
            .ShouldBe(("li-4100000001", "linkedIn", "remote", "senior", "US", "en", "Payments team", "2026-12-01"));
        var stored = posting.GetProperty("salary");
        (stored.GetProperty("min").GetInt32(), stored.GetProperty("currency").GetString(), stored.GetProperty("period").GetString())
            .ShouldBe((120000, "USD", "year"));
        posting.GetProperty("duplicateKey").GetString().ShouldBe("acme s a|backend dev");
        posting.GetProperty("requirements").GetArrayLength().ShouldBe(2);
    }

    [Fact]
    public async Task Put_AcceptsABodyWithoutSeniorityUrlSummaryOrSalary()
    {
        var body = new
        {
            title = "Backend dev",
            company = "Acme",
            source = "indeed",
            workMode = "hybrid",
            country = "BR",
            language = "pt",
            requirements = Array.Empty<object>(),
            seenOn = "2026-12-01",
        };

        var posting = await ReadAsync(await PutAsync("in-abc123", body));

        (posting.GetProperty("seniority").GetString(), posting.GetProperty("summary").GetString())
            .ShouldBe(("unspecified", ""));
        posting.TryGetProperty("salary", out _).ShouldBeFalse();
        posting.TryGetProperty("url", out _).ShouldBeFalse();
    }

    [Fact]
    public async Task Put_SeenAgainKeepsTheFirstDay()
    {
        await PutAsync("li-1", Body(seenOn: "2026-12-01"));

        var again = await ReadAsync(await PutAsync("li-1", Body("Senior dev", seenOn: "2026-12-05")));

        (again.GetProperty("title").GetString(), again.GetProperty("seenOn").GetString())
            .ShouldBe(("Senior dev", "2026-12-01"));
    }

    [Fact]
    public async Task Put_ABadCountryIsBadRequestNamingTheValue()
    {
        var body = new
        {
            title = "Dev",
            company = "Acme",
            source = "linkedIn",
            workMode = "remote",
            country = "Brazil",
            language = "pt",
            requirements = Array.Empty<object>(),
            seenOn = "2026-12-01",
        };

        var response = await PutAsync("li-1", body);

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await response.Content.ReadAsStringAsync()).ShouldContain("Brazil");
    }

    [Fact]
    public async Task Get_ListsThePostingsSeenSinceTheDayOrAllOfThem()
    {
        await PutAsync("old", Body(seenOn: "2026-11-20"));
        await PutAsync("new", Body(seenOn: "2026-12-05"));

        (await ListedIdsAsync("?since=2026-12-01")).ShouldBe(["new"]);
        (await ListedIdsAsync()).ShouldBe(["new", "old"]);
    }

    [Fact]
    public async Task Delete_RemovesThePostingButNotAJobWithTheSameId()
    {
        await PutAsync("li-1", Body());
        await _client.PutAsJsonAsync("/jobs/li-1", new
        {
            title = "Backend dev",
            company = "Acme",
            source = "linkedIn",
            workMode = "remote",
            requirements = Array.Empty<object>(),
            initialStatus = "saved",
            on = "2026-12-01",
        });

        var deleted = await _client.DeleteAsync("/job-postings/li-1");

        deleted.StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await ListedIdsAsync()).ShouldBeEmpty();
        (await ReadAsync(await _client.GetAsync("/jobs"))).GetArrayLength().ShouldBe(1);
    }
}
