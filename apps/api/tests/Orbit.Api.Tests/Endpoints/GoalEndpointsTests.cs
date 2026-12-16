using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Orbit.Api.Endpoints;
using Shouldly;

namespace Orbit.Api.Tests.Endpoints;

public sealed class GoalEndpointsTests : IAsyncLifetime, IDisposable
{
    private readonly ApiFactory _factory = new();
    private readonly HttpClient _client;

    public GoalEndpointsTests()
    {
        _client = _factory.CreateClient();
    }

    public async Task InitializeAsync()
    {
        var response = await _client.PostAsJsonAsync("/categories",
            new CreateCategoryRequest("study", "Study", "#7DD3FC"));
        response.EnsureSuccessStatusCode();
    }

    public Task DisposeAsync() => Task.CompletedTask;

    public void Dispose() => _factory.Dispose();

    [Fact]
    public async Task Post_CreatesObjectiveSpelledLikeTheWebApp()
    {
        var response = await PostGoalAsync(new
        {
            id = "g2",
            categoryId = "study",
            title = "Finish the course",
            type = "objective",
            period = "custom",
            target = 12,
            unit = "modules",
            deadline = "2026-12-15",
        });

        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        var goal = (await _client.GetFromJsonAsync<JsonArray>("/goals?date=2026-10-28"))!.Single()!;
        goal["type"]!.GetValue<string>().ShouldBe("objective");
        goal["period"]!.GetValue<string>().ShouldBe("custom");
        goal["deadline"]!.GetValue<string>().ShouldBe("2026-12-15");
        goal["done"]!.GetValue<int>().ShouldBe(0);
    }

    [Fact]
    public async Task Post_StoresTargetsPerKindOfWeek()
    {
        await CreateGoalAsync(new
        {
            id = "g1",
            categoryId = "study",
            title = "Draw",
            type = "frequency",
            period = "weekly",
            target = 3,
            weekTargets = new[] { new { routineId = "intense", target = 0 }, new { routineId = "light", target = 2 } },
        });

        var goal = (await _client.GetFromJsonAsync<JsonArray>("/goals?date=2026-10-28"))!.Single()!;

        goal["weekTargets"]!.ToJsonString().ShouldBe("""[{"routineId":"intense","target":0},{"routineId":"light","target":2}]""");
    }

    [Fact]
    public async Task Post_AnswersAGoalWithoutTargetsPerKindOfWeekWithAnEmptyList()
    {
        await CreateGoalAsync(WeeklyGoal("g1"));

        var goal = (await _client.GetFromJsonAsync<JsonArray>("/goals?date=2026-10-28"))!.Single()!;

        goal["weekTargets"]!.AsArray().ShouldBeEmpty();
    }

    [Fact]
    public async Task Post_TargetsPerKindOfWeekOnAnObjectiveIsBadRequest()
    {
        var response = await PostGoalAsync(new
        {
            id = "g2",
            categoryId = "study",
            title = "Finish the course",
            type = "objective",
            period = "custom",
            target = 1,
            deadline = "2026-12-15",
            weekTargets = new[] { new { routineId = "light", target = 2 } },
        });

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await response.Content.ReadAsStringAsync()).ShouldContain("weekly frequency goal");
    }

    [Fact]
    public async Task Put_ReplacesTheTargetsPerKindOfWeek()
    {
        await CreateGoalAsync(WeeklyGoal("g1"));

        var response = await _client.PutAsJsonAsync("/goals/g1?date=2026-10-28", new
        {
            title = "Study C# 5x a week",
            period = "weekly",
            target = 5,
            weekTargets = new[] { new { routineId = "light", target = 1 } },
        });

        response.EnsureSuccessStatusCode();
        var goal = (await _client.GetFromJsonAsync<JsonArray>("/goals?date=2026-10-28"))!.Single()!;
        goal["weekTargets"]!.ToJsonString().ShouldBe("""[{"routineId":"light","target":1}]""");
    }

    [Fact]
    public async Task Post_OmitsAbsentOptionalFields()
    {
        await CreateGoalAsync(WeeklyGoal("g1"));

        var goal = (await _client.GetFromJsonAsync<JsonArray>("/goals?date=2026-10-28"))!.Single()!.AsObject();

        goal.ContainsKey("unit").ShouldBeFalse();
        goal.ContainsKey("deadline").ShouldBeFalse();
    }

    [Fact]
    public async Task Post_UnknownCategoryIsNotFound()
    {
        var response = await PostGoalAsync(WeeklyGoal("g1", categoryId: "missing"));

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Post_RetryOfTheSameGoalIsOk()
    {
        await CreateGoalAsync(WeeklyGoal("g1"));

        var retry = await PostGoalAsync(WeeklyGoal("g1"));

        retry.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Post_SameIdWithAnotherDefinitionIsConflict()
    {
        await CreateGoalAsync(WeeklyGoal("g1"));

        var clash = await PostGoalAsync(new
        {
            id = "g1",
            categoryId = "study",
            title = "Study twice a week",
            type = "frequency",
            period = "weekly",
            target = 2,
        });

        clash.StatusCode.ShouldBe(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task Post_BrokenRuleIsBadRequest()
    {
        var response = await PostGoalAsync(new
        {
            id = "g1",
            categoryId = "study",
            title = "Read",
            type = "frequency",
            period = "custom",
            target = 3,
        });

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }


    [Fact]
    public async Task Get_WithoutADateIsBadRequest()
    {
        var response = await _client.GetAsync("/goals");

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task PutAchievement_MarksAnObjectiveAchievedOnTheDay()
    {
        await CreateGoalAsync(CourseObjective());

        var response = await _client.PutAsJsonAsync("/goals/g2/achievement", new { date = "2026-10-28", achieved = true });

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var goal = (await response.Content.ReadFromJsonAsync<JsonObject>())!;
        (goal["achievedOn"]!.GetValue<string>(), goal["done"]!.GetValue<int>()).ShouldBe(("2026-10-28", 12));
    }

    [Fact]
    public async Task PutAchievement_TakesTheMarkBack()
    {
        await CreateGoalAsync(CourseObjective());
        (await _client.PutAsJsonAsync("/goals/g2/achievement", new { date = "2026-10-28", achieved = true }))
            .EnsureSuccessStatusCode();

        var response = await _client.PutAsJsonAsync("/goals/g2/achievement", new { date = "2026-10-28", achieved = false });

        var goal = (await response.Content.ReadFromJsonAsync<JsonObject>())!;
        (goal.ContainsKey("achievedOn"), goal["done"]!.GetValue<int>()).ShouldBe((false, 0));
    }

    [Fact]
    public async Task PutAchievement_OnAFrequencyGoalIsBadRequest()
    {
        await CreateGoalAsync(WeeklyGoal("g1"));

        var response = await _client.PutAsJsonAsync("/goals/g1/achievement", new { date = "2026-10-28", achieved = true });

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task PutAchievement_UnknownGoalIsNotFound()
    {
        var response = await _client.PutAsJsonAsync("/goals/missing/achievement", new { date = "2026-10-28", achieved = true });

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task PostProgress_IsGone()
    {
        await CreateGoalAsync(WeeklyGoal("g1"));

        var response = await _client.PostAsJsonAsync(
            "/goals/g1/progress", new { eventId = "e1", date = "2026-10-28", amount = 1 });

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Put_EditsTheGoalButNotItsTypeOrCategory()
    {
        await CreateGoalAsync(WeeklyGoal("g1"));

        var response = await _client.PutAsJsonAsync("/goals/g1?date=2026-10-28", new
        {
            title = "Study C# 3x a week",
            period = "monthly",
            target = 3,
            tracking = "blocks",
            type = "objective",
            categoryId = "other",
        });

        var goal = (await response.Content.ReadFromJsonAsync<JsonObject>())!;
        (goal["title"]!.GetValue<string>(), goal["period"]!.GetValue<string>(), goal["target"]!.GetValue<int>(),
            goal["tracking"]!.GetValue<string>(), goal["type"]!.GetValue<string>(), goal["categoryId"]!.GetValue<string>())
            .ShouldBe(("Study C# 3x a week", "monthly", 3, "blocks", "frequency", "study"));
    }

    [Fact]
    public async Task Put_BrokenRuleIsBadRequest()
    {
        await CreateGoalAsync(WeeklyGoal("g1"));

        var broken = await _client.PutAsJsonAsync(
            "/goals/g1?date=2026-10-28", new { title = "Study", period = "weekly", target = 0 });

        broken.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Put_UnknownGoalIsNotFound()
    {
        var unknown = await _client.PutAsJsonAsync(
            "/goals/missing?date=2026-10-28", new { title = "Study", period = "weekly", target = 3 });

        unknown.StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Theory]
    [InlineData("type", 7)]
    [InlineData("period", 9)]
    public async Task Post_RejectsANumberWhereAnEnumNameIsExpected(string field, int number)
    {
        var body = new System.Text.Json.Nodes.JsonObject
        {
            ["id"] = "g1",
            ["categoryId"] = "study",
            ["title"] = "Study",
            ["type"] = "frequency",
            ["period"] = "weekly",
            ["target"] = 5,
        };
        body[field] = number;

        var response = await _client.PostAsJsonAsync("/goals?date=2026-10-28", body);

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Delete_RemovesTheGoalAndRepeatsAsNoContent()
    {
        await CreateGoalAsync(WeeklyGoal("g1"));

        var first = await _client.DeleteAsync("/goals/g1?date=2026-10-28");
        var retry = await _client.DeleteAsync("/goals/g1?date=2026-10-28");

        (first.StatusCode, retry.StatusCode).ShouldBe((HttpStatusCode.NoContent, HttpStatusCode.NoContent));
        (await _client.GetFromJsonAsync<JsonArray>("/goals?date=2026-10-28"))!.ShouldBeEmpty();
    }

    [Fact]
    public async Task Delete_KeepsTheGoalForTheDaysBeforeItWhenDeletedsAreRequested()
    {
        await CreateGoalAsync(WeeklyGoal("g1"));
        await _client.DeleteAsync("/goals/g1?date=2026-10-28");

        var before = await _client.GetFromJsonAsync<JsonArray>("/goals?date=2026-10-27&includeDeleted=true");
        var onTheDay = await _client.GetFromJsonAsync<JsonArray>("/goals?date=2026-10-28&includeDeleted=true");

        (before!.Count, onTheDay!.Count).ShouldBe((1, 0));
    }

    [Fact]
    public async Task Delete_WithoutADayIsRejected()
    {
        await CreateGoalAsync(WeeklyGoal("g1"));

        (await _client.DeleteAsync("/goals/g1")).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task PutAchievement_CountsForTheWeekOfTheDayOnly()
    {
        await CreateGoalAsync(new
        {
            id = "g5",
            categoryId = "study",
            title = "Ship a side project",
            type = "objective",
            period = "weekly",
            target = 1,
        });
        (await _client.PutAsJsonAsync("/goals/g5/achievement", new { date = "2026-10-28", achieved = true }))
            .EnsureSuccessStatusCode();

        var nextWeek = (await _client.GetFromJsonAsync<JsonArray>("/goals?date=2026-11-02"))!.Single()!.AsObject();

        (nextWeek.ContainsKey("achievedOn"), nextWeek["done"]!.GetValue<int>()).ShouldBe((false, 0));
    }

    private Task<HttpResponseMessage> PostGoalAsync(object body) => _client.PostAsJsonAsync("/goals?date=2026-10-28", body);

    /// <summary>
    /// Stores a goal, failing the test right away if that does not work: deletes answer 204 and unknown
    /// goals 404 even when nothing was saved, so the tests built on it would pass anyway.
    /// </summary>
    private async Task CreateGoalAsync(object body) => (await PostGoalAsync(body)).EnsureSuccessStatusCode();

    private static object WeeklyGoal(string id, string categoryId = "study") => new
    {
        id,
        categoryId,
        title = "Study C# 5x a week",
        type = "frequency",
        period = "weekly",
        target = 5,
    };

    private static object CourseObjective() => new
    {
        id = "g2",
        categoryId = "study",
        title = "Finish the C# course",
        type = "objective",
        period = "custom",
        target = 12,
        unit = "modules",
        deadline = "2026-12-15",
    };
}
