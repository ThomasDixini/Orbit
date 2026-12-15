using System.Net;
using System.Net.Http.Json;
using Orbit.Api.Domain.Tasks;
using Orbit.Api.Endpoints;
using Shouldly;

namespace Orbit.Api.Tests.Endpoints;

public sealed class TaskEndpointsTests : IDisposable
{
    private readonly ApiFactory _factory = new();
    private readonly HttpClient _client;

    public TaskEndpointsTests()
    {
        _client = _factory.CreateClient();
    }

    public void Dispose() => _factory.Dispose();

    [Fact]
    public async Task Put_SavesAWeeklyTaskWithTheRepeatSpelledAsTheWebApp()
    {
        var response = await _client.PutAsJsonAsync("/tasks/t1", new { title = "Gym", repeat = "weekly", days = new[] { 0, 2 } });

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var body = await response.Content.ReadAsStringAsync();
        body.ShouldContain("\"repeat\":\"weekly\"");
        body.ShouldNotContain("\"date\"");
    }

    [Theory]
    [InlineData("monthly")]
    [InlineData("yearly")]
    public async Task Put_SavesAMonthlyOrYearlyTaskWithItsStartDate(string repeat)
    {
        var response = await _client.PutAsJsonAsync("/tasks/t1", new { title = "Pay rent", repeat, date = "2026-10-05" });

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var body = await response.Content.ReadAsStringAsync();
        body.ShouldContain($"\"repeat\":\"{repeat}\"");
        body.ShouldContain("\"date\":\"2026-10-05\"");
    }

    [Fact]
    public async Task Put_KeepsTheBlockOfATask_AndOmitsItWhenThereIsNone()
    {
        var linked = await _client.PutAsJsonAsync("/tasks/t1", new { title = "Drink water", repeat = "daily", blockId = "breakfast" });
        var free = await _client.PutAsJsonAsync("/tasks/t2", new { title = "Read", repeat = "daily" });

        (await linked.Content.ReadAsStringAsync()).ShouldContain("\"blockId\":\"breakfast\"");
        (await free.Content.ReadAsStringAsync()).ShouldNotContain("blockId");
    }

    [Fact]
    public async Task Put_MonthlyWithoutDateIsBadRequest()
    {
        var response = await _client.PutAsJsonAsync("/tasks/t1", new { title = "Pay rent", repeat = "monthly" });

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Put_OnceWithoutDateIsBadRequest()
    {
        var response = await _client.PutAsJsonAsync("/tasks/t1", new { title = "Call", repeat = "once" });

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Completions_MarkUnmarkAndListByDate()
    {
        await SaveDailyReadAsync();

        var marked = await _client.PutAsync("/tasks/t1/completions/2026-10-27", null);
        var done = await _client.GetFromJsonAsync<string[]>("/task-completions?date=2026-10-27");
        var unmarked = await _client.DeleteAsync("/tasks/t1/completions/2026-10-27");

        (marked.StatusCode, unmarked.StatusCode).ShouldBe((HttpStatusCode.NoContent, HttpStatusCode.NoContent));
        done.ShouldBe(["t1"]);
        (await _client.GetFromJsonAsync<string[]>("/task-completions?date=2026-10-27")).ShouldBeEmpty();
    }

    [Fact]
    public async Task Completions_OnAnUnknownTaskAreNotFound()
    {
        var response = await _client.PutAsync("/tasks/missing/completions/2026-10-27", null);

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Completions_UnmarkingADeletedTaskIsNoContent()
    {
        await SaveDailyReadAsync();
        (await _client.DeleteAsync("/tasks/t1")).EnsureSuccessStatusCode();

        var response = await _client.DeleteAsync("/tasks/t1/completions/2026-10-27");

        response.StatusCode.ShouldBe(HttpStatusCode.NoContent);
    }

    [Fact]
    public async Task Delete_RemovesTheTask()
    {
        await SaveDailyReadAsync();

        var response = await _client.DeleteAsync("/tasks/t1");

        response.StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await _client.GetFromJsonAsync<TaskResponse[]>("/tasks")).ShouldBeEmpty();
    }

    /// <summary>Stores task t1, failing the test right away if that does not work (a delete would pass anyway).</summary>
    private async Task SaveDailyReadAsync()
    {
        (await _client.PutAsJsonAsync("/tasks/t1", new { title = "Read", repeat = "daily" })).EnsureSuccessStatusCode();
    }
}
