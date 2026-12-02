using System.Net;
using System.Net.Http.Json;
using Shouldly;

namespace Orbit.Api.Tests.Endpoints;

public sealed class IncomeSplitMoveEndpointsTests : IDisposable
{
    private readonly ApiFactory _factory = new();
    private readonly HttpClient _client;

    public IncomeSplitMoveEndpointsTests()
    {
        _client = _factory.CreateClient();
    }

    public void Dispose() => _factory.Dispose();

    private static object Part(string id, int percent) =>
        new { id, name = id, percent, color = 1, categoryIds = Array.Empty<string>() };

    private async Task SavePlanAsync() =>
        (await _client.PutAsJsonAsync(
            "/income-split",
            new { baseIncomeCents = 950000, parts = new[] { Part("fun", 10), Part("invest", 20) } }))
        .EnsureSuccessStatusCode();

    private static object Move(long amountCents = 20000, string to = "invest") =>
        new { month = "2026-11", fromPartId = "fun", toPartId = to, amountCents };

    [Fact]
    public async Task Get_AnswersNothingBeforeTheFirstMove()
    {
        (await _client.GetStringAsync("/income-split/moves?month=2026-11")).ShouldBe("[]");
    }

    [Fact]
    public async Task Put_StoresTheMoveAndGetListsItInItsMonth()
    {
        await SavePlanAsync();

        var response = await _client.PutAsJsonAsync("/income-split/moves/m1", Move());

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await _client.GetStringAsync("/income-split/moves?month=2026-11")).ShouldBe(
            "[{\"id\":\"m1\",\"month\":\"2026-11\",\"fromPartId\":\"fun\",\"toPartId\":\"invest\",\"amountCents\":20000}]");
        (await _client.GetStringAsync("/income-split/moves?month=2026-12")).ShouldBe("[]");
    }

    [Fact]
    public async Task Put_APartThatIsNotInThePlanIsNotFound()
    {
        await SavePlanAsync();

        var response = await _client.PutAsJsonAsync("/income-split/moves/m1", Move(to: "travel"));

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Put_AnAmountOfZeroIsBadRequest()
    {
        await SavePlanAsync();

        var response = await _client.PutAsJsonAsync("/income-split/moves/m1", Move(amountCents: 0));

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await response.Content.ReadAsStringAsync()).ShouldContain("received 0");
    }

    [Fact]
    public async Task Delete_RemovesTheMoveAndAnswersNoContentEvenWhenItIsGone()
    {
        await SavePlanAsync();
        await _client.PutAsJsonAsync("/income-split/moves/m1", Move());

        var first = await _client.DeleteAsync("/income-split/moves/m1");
        var second = await _client.DeleteAsync("/income-split/moves/m1");

        (first.StatusCode, second.StatusCode).ShouldBe((HttpStatusCode.NoContent, HttpStatusCode.NoContent));
        (await _client.GetStringAsync("/income-split/moves?month=2026-11")).ShouldBe("[]");
    }
}
