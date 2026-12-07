using Orbit.Api.Application.Finances;
using Orbit.Api.Domain.Finances;

namespace Orbit.Api.Endpoints;

/// <summary>How a sinking fund repeats; which fields apply depends on the kind.</summary>
public sealed record ScheduleBody(
    SinkingFundScheduleKind Kind, int? IntervalMonths = null, DateOnly? NextDueDate = null,
    int? Month = null, int? Day = null)
{
    public SinkingFundScheduleCommand ToCommand() => new(Kind, IntervalMonths, NextDueDate, Month, Day);
}

/// <summary>Body of <c>PUT /sinking-funds/{id}</c>; the id comes from the route.</summary>
public sealed record SaveSinkingFundRequest(
    string Description, string CategoryId, long AmountCents, ScheduleBody Schedule)
{
    public SaveSinkingFundCommand ToCommand(string id, DateOnly today) =>
        new(id, Description, CategoryId, AmountCents, Schedule.ToCommand(), today);
}

/// <summary>Body of <c>POST /sinking-funds/roll</c>.</summary>
public sealed record RollSinkingFundsRequest(DateOnly Today);

public sealed record SinkingFundScheduleResponse(
    SinkingFundScheduleKind Kind, int IntervalMonths, int? Month, int Day, DateOnly NextDueDate);

/// <summary>A cycle end that left money beyond the bill, waiting for the choice of what to do with it.</summary>
public sealed record PendingClosureResponse(DateOnly DueDate, long AmountCents, long HeldCents, long SurplusCents)
{
    public static PendingClosureResponse? From(PendingSinkingFundClosure? pending) =>
        pending is null
            ? null
            : new(pending.Closure.DueDate, pending.Closure.AmountCents, pending.HeldCents, pending.SurplusCents);
}

/// <summary>
/// A fund as the page shows it: <c>savedCents</c> is what should be set aside by today, <c>depositedCents</c>
/// what the transactions linked to it really set aside.
/// </summary>
public sealed record SinkingFundResponse(
    string Id, string Description, string CategoryId, long AmountCents, SinkingFundScheduleResponse Schedule,
    long SavedCents, long MonthlyCents, DateOnly CycleStart, long DepositedCents, PendingClosureResponse? PendingClosure)
{
    public static SinkingFundResponse From(SinkingFund fund, DateOnly today, SinkingFundLedger? ledger = null) =>
        new(fund.Id, fund.Description, fund.CategoryId, fund.AmountCents,
            new SinkingFundScheduleResponse(
                fund.Schedule.Kind, fund.Schedule.IntervalMonths, fund.Schedule.Month, fund.Schedule.DueDay,
                fund.NextDueDate),
            fund.SavedCents(today), fund.MonthlyCents, fund.CycleStart, ledger?.HeldCents ?? 0,
            PendingClosureResponse.From(ledger?.Pending));
}

public sealed record SinkingFundsResponse(IReadOnlyList<SinkingFundResponse> Funds, long TotalMonthlyCents)
{
    public static SinkingFundsResponse From(SinkingFundsOverview overview, DateOnly today) =>
        new(overview.Funds.Select(summary => SinkingFundResponse.From(summary.Fund, today, summary.Ledger)).ToList(),
            overview.TotalMonthlyCents);
}

/// <summary>Body of <c>PUT /sinking-funds/{id}/closures/{dueDate}</c>.</summary>
public sealed record DecideClosureRequest(SinkingFundClosureChoice Choice);

public sealed record SinkingFundClosureResponse(
    string FundId, DateOnly DueDate, long AmountCents, SinkingFundClosureChoice? Choice)
{
    public static SinkingFundClosureResponse From(SinkingFundClosure closure) =>
        new(closure.FundId, closure.DueDate, closure.AmountCents, closure.Choice);
}

/// <summary>HTTP routes for the sinking funds that save up for bills paid from time to time.</summary>
public static class SinkingFundEndpoints
{
    /// <summary>
    /// Maps <c>GET /sinking-funds?today=YYYY-MM-DD</c>, <c>PUT /sinking-funds/{id}?today=YYYY-MM-DD</c>,
    /// <c>DELETE /sinking-funds/{id}</c>, <c>POST /sinking-funds/roll</c> and
    /// <c>PUT /sinking-funds/{id}/closures/{dueDate}</c>.
    /// </summary>
    /// <example><code>app.MapSinkingFundEndpoints();</code></example>
    public static IEndpointRouteBuilder MapSinkingFundEndpoints(this IEndpointRouteBuilder routes)
    {
        routes.MapGet("/sinking-funds", ListAsync);
        routes.MapPut("/sinking-funds/{id}", SaveAsync);
        routes.MapDelete("/sinking-funds/{id}", DeleteAsync);
        routes.MapPost("/sinking-funds/roll", RollAsync);
        routes.MapPut("/sinking-funds/{id}/closures/{dueDate}", DecideClosureAsync);
        return routes;
    }

    private static async Task<IResult> DecideClosureAsync(
        string id, DateOnly dueDate, DecideClosureRequest request, DecideSinkingFundClosure decide,
        CancellationToken cancellationToken)
    {
        var closure = await decide.ExecuteAsync(new DecideSinkingFundClosureCommand(id, dueDate, request.Choice), cancellationToken);
        return Results.Ok(SinkingFundClosureResponse.From(closure));
    }

    private static async Task<IResult> ListAsync(
        DateOnly today, ListSinkingFunds listSinkingFunds, CancellationToken cancellationToken)
    {
        var overview = await listSinkingFunds.ExecuteAsync(today, cancellationToken);
        return Results.Ok(SinkingFundsResponse.From(overview, today));
    }

    private static async Task<IResult> SaveAsync(
        string id, DateOnly today, SaveSinkingFundRequest request, SaveSinkingFund saveSinkingFund,
        CancellationToken cancellationToken)
    {
        var saved = await saveSinkingFund.ExecuteAsync(request.ToCommand(id, today), cancellationToken);
        return Results.Ok(SinkingFundResponse.From(saved, today));
    }

    private static async Task<IResult> DeleteAsync(
        string id, DeleteSinkingFund deleteSinkingFund, CancellationToken cancellationToken)
    {
        await deleteSinkingFund.ExecuteAsync(id, cancellationToken);
        return Results.NoContent();
    }

    private static async Task<IResult> RollAsync(
        RollSinkingFundsRequest request, RollSinkingFunds rollSinkingFunds, CancellationToken cancellationToken)
    {
        var created = await rollSinkingFunds.ExecuteAsync(request.Today, cancellationToken);
        return Results.Ok(created.Select(BillResponse.From));
    }
}
