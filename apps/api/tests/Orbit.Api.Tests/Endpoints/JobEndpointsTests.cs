using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Shouldly;

namespace Orbit.Api.Tests.Endpoints;

public sealed class JobEndpointsTests : IDisposable
{
    private readonly ApiFactory _factory = new();
    private readonly HttpClient _client;

    public JobEndpointsTests()
    {
        _client = _factory.CreateClient();
    }

    public void Dispose() => _factory.Dispose();

    private static object Body(
        string title = "Backend dev", string? url = null, object[]? requirements = null,
        string initialStatus = "saved", string on = "2026-11-03") =>
        new
        {
            title,
            company = "Acme",
            source = "linkedIn",
            workMode = "onSite",
            url,
            notes = "Night shift",
            requirements = requirements ?? [],
            initialStatus,
            on,
        };

    private static object Requirement(string name, string level = "required") => new { name, level };

    private Task<HttpResponseMessage> PutAsync(string id, object body) =>
        _client.PutAsJsonAsync($"/jobs/{id}", body);

    private Task<HttpResponseMessage> MoveAsync(string id, string status, string on) =>
        _client.PostAsJsonAsync($"/jobs/{id}/moves", new { status, on });

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response)
    {
        using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return document.RootElement.Clone();
    }

    private static string[] HistoryOf(JsonElement job) =>
        job.GetProperty("statusChanges").EnumerateArray()
            .Select(change => $"{change.GetProperty("status").GetString()}@{change.GetProperty("on").GetString()}")
            .ToArray();

    [Fact]
    public async Task Put_CreatesTheJobAndEchoesEveryFieldWithCamelCaseEnums()
    {
        var response = await PutAsync("j1", Body(url: "https://acme.test/jobs/1", requirements: [Requirement("C#")]));

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var job = await ReadAsync(response);
        (job.GetProperty("id").GetString(), job.GetProperty("title").GetString(), job.GetProperty("company").GetString(),
            job.GetProperty("source").GetString(), job.GetProperty("workMode").GetString(),
            job.GetProperty("url").GetString(), job.GetProperty("notes").GetString(), job.GetProperty("status").GetString())
            .ShouldBe(("j1", "Backend dev", "Acme", "linkedIn", "onSite", "https://acme.test/jobs/1", "Night shift", "saved"));
        job.GetProperty("requirements")[0].GetProperty("level").GetString().ShouldBe("required");
        HistoryOf(job).ShouldBe(["saved@2026-11-03"]);
    }

    [Fact]
    public async Task Put_OmitsTheUrlWhenThereIsNone()
    {
        var job = await ReadAsync(await PutAsync("j1", Body()));

        job.TryGetProperty("url", out _).ShouldBeFalse();
    }

    // Regression: the web form leaves out an empty link, and a body without "url" or "notes" answered 400.
    [Fact]
    public async Task Put_AcceptsABodyWithoutUrlAndNotes()
    {
        var body = new
        {
            title = "Backend dev",
            company = "Acme",
            source = "gupy",
            workMode = "remote",
            requirements = Array.Empty<object>(),
            initialStatus = "saved",
            on = "2026-11-03",
        };

        var response = await PutAsync("j1", body);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await ReadAsync(response)).GetProperty("notes").GetString().ShouldBe("");
    }

    [Fact]
    public async Task Put_ReturnsIsoTimestampsWithAnOffset()
    {
        var job = await ReadAsync(await PutAsync("j1", Body()));

        foreach (var property in new[] { "createdAt", "updatedAt" })
        {
            var text = job.GetProperty(property).GetString()!;
            DateTimeOffset.TryParse(text, out _).ShouldBeTrue();
            text.EndsWith("+00:00", StringComparison.Ordinal).ShouldBeTrue();
        }
    }

    [Fact]
    public async Task Put_AgainEditsTheDetailsKeepingTheHistory()
    {
        await PutAsync("j1", Body());
        await MoveAsync("j1", "applied", "2026-11-05");

        var edited = await ReadAsync(await PutAsync("j1", Body(title: "Senior dev", initialStatus: "offer", on: "2026-11-09")));

        edited.GetProperty("title").GetString().ShouldBe("Senior dev");
        HistoryOf(edited).ShouldBe(["saved@2026-11-03", "applied@2026-11-05"]);
    }

    [Fact]
    public async Task Get_ListsTheJobsWithTheirHistory()
    {
        await PutAsync("j1", Body());
        await MoveAsync("j1", "inReview", "2026-11-04");

        var list = await ReadAsync(await _client.GetAsync("/jobs"));

        list.GetArrayLength().ShouldBe(1);
        list[0].GetProperty("status").GetString().ShouldBe("inReview");
        HistoryOf(list[0]).ShouldBe(["saved@2026-11-03", "inReview@2026-11-04"]);
    }

    [Fact]
    public async Task PostMove_AppendsTheStatusChange()
    {
        await PutAsync("j1", Body());

        var response = await MoveAsync("j1", "applied", "2026-11-05");

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        HistoryOf(await ReadAsync(response)).ShouldBe(["saved@2026-11-03", "applied@2026-11-05"]);
    }

    [Fact]
    public async Task PostMove_TheSameMoveTwiceReturnsOkBothTimesWithOneHistoryEntry()
    {
        await PutAsync("j1", Body());

        var first = await MoveAsync("j1", "applied", "2026-11-05");
        var second = await MoveAsync("j1", "applied", "2026-11-05");

        (first.StatusCode, second.StatusCode).ShouldBe((HttpStatusCode.OK, HttpStatusCode.OK));
        HistoryOf(await ReadAsync(second)).ShouldBe(["saved@2026-11-03", "applied@2026-11-05"]);
    }

    [Fact]
    public async Task PostMove_ToTheSameStatusOnAnotherDayIsBadRequest()
    {
        await PutAsync("j1", Body());

        var response = await MoveAsync("j1", "saved", "2026-11-05");

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task PostMove_UnknownJobIsNotFound()
    {
        var response = await MoveAsync("missing", "applied", "2026-11-05");

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task DeleteLastMove_ReturnsTheJobWithoutItsLastChange()
    {
        await PutAsync("j1", Body());
        await MoveAsync("j1", "applied", "2026-11-05");

        var response = await _client.DeleteAsync("/jobs/j1/moves/last");

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var job = await ReadAsync(response);
        job.GetProperty("status").GetString().ShouldBe("saved");
        HistoryOf(job).ShouldBe(["saved@2026-11-03"]);
    }

    [Fact]
    public async Task DeleteLastMove_UnknownJobIsNotFound()
    {
        var response = await _client.DeleteAsync("/jobs/missing/moves/last");

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task DeleteLastMove_OnAJobWithASingleChangeIsBadRequest()
    {
        await PutAsync("j1", Body());

        var response = await _client.DeleteAsync("/jobs/j1/moves/last");

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Delete_RemovesTheJobAndAnUnknownIdAlsoReturnsNoContent()
    {
        await PutAsync("j1", Body());

        var removed = await _client.DeleteAsync("/jobs/j1");
        var unknown = await _client.DeleteAsync("/jobs/missing");

        (removed.StatusCode, unknown.StatusCode).ShouldBe((HttpStatusCode.NoContent, HttpStatusCode.NoContent));
        (await ReadAsync(await _client.GetAsync("/jobs"))).GetArrayLength().ShouldBe(0);
    }

    [Fact]
    public async Task Put_DuplicateRequirementIsBadRequestNamingTheSkill()
    {
        var response = await PutAsync("j1", Body(requirements: [Requirement("C#"), Requirement("c#", "desired")]));

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await response.Content.ReadAsStringAsync()).ShouldContain("c#");
    }

    [Fact]
    public async Task Put_ABlankTitleIsBadRequest()
    {
        var response = await PutAsync("j1", Body(title: "   "));

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Put_AnEnumGivenAsANumberIsBadRequest()
    {
        var body = new
        {
            title = "Dev",
            company = "Acme",
            source = 0,
            workMode = "remote",
            requirements = Array.Empty<object>(),
            initialStatus = "saved",
            on = "2026-11-03",
        };

        var response = await PutAsync("j1", body);

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Put_ADayFarInTheFutureIsBadRequest()
    {
        var response = await PutAsync("j1", Body(on: "2999-01-01"));

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Get_AnotherUserDoesNotSeeMyJobs()
    {
        await PutAsync("j1", Body());
        var other = _factory.CreateClientFor("bia@test.local");

        var list = await ReadAsync(await other.GetAsync("/jobs"));
        var move = await other.PostAsJsonAsync("/jobs/j1/moves", new { status = "applied", on = "2026-11-05" });

        (list.GetArrayLength(), move.StatusCode).ShouldBe((0, HttpStatusCode.NotFound));
    }

    [Fact]
    public async Task EveryRoute_RejectsARequestWithoutAToken()
    {
        var anonymous = _factory.CreateAnonymousClient();

        var responses = new[]
        {
            await anonymous.GetAsync("/jobs"),
            await anonymous.PutAsJsonAsync("/jobs/j1", Body()),
            await anonymous.PostAsJsonAsync("/jobs/j1/moves", new { status = "applied", on = "2026-11-05" }),
            await anonymous.DeleteAsync("/jobs/j1/moves/last"),
            await anonymous.DeleteAsync("/jobs/j1"),
        };

        responses.Select(response => response.StatusCode).ShouldAllBe(code => code == HttpStatusCode.Unauthorized);
    }
}
