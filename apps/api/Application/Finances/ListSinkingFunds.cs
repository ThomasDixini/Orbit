using Orbit.Api.Domain.Finances;

namespace Orbit.Api.Application.Finances;

/// <summary>
/// A sinking fund with what should be saved of it on the day, when its current cycle began, and what the
/// transactions set aside for it really add up to.
/// </summary>
public sealed record SinkingFundSummary(SinkingFund Fund, long SavedCents, DateOnly CycleStart, SinkingFundLedger Ledger);

public sealed record SinkingFundsOverview(IReadOnlyList<SinkingFundSummary> Funds, long TotalMonthlyCents);

/// <summary>Every sinking fund, with the total to set aside each month.</summary>
public sealed class ListSinkingFunds(ISinkingFundRepository funds, IMoneyTransactionRepository transactions)
{
    /// <summary>
    /// Reads the funds as of a day, each with the money its transactions set aside.
    /// </summary>
    /// <example><code>var overview = await listSinkingFunds.ExecuteAsync(new DateOnly(2026, 11, 11), ct);</code></example>
    public async Task<SinkingFundsOverview> ExecuteAsync(DateOnly today, CancellationToken cancellationToken)
    {
        var stored = await funds.ListAsync(cancellationToken);
        var movements = (await transactions.ListInSinkingFundsAsync(cancellationToken))
            .ToLookup(transaction => transaction.SinkingFundId!, ToMovement);
        var closures = (await funds.ListClosuresAsync(cancellationToken)).ToLookup(closure => closure.FundId);
        var summaries = stored
            .Select(fund => new SinkingFundSummary(
                fund, fund.SavedCents(today), fund.CycleStart, SinkingFundLedger.Replay(movements[fund.Id], closures[fund.Id])))
            .ToList();
        return new SinkingFundsOverview(summaries, stored.Sum(fund => fund.MonthlyCents));
    }

    private static SinkingFundMovement ToMovement(MoneyTransaction transaction) =>
        new(transaction.Date, transaction.SinkingFundCents);
}
