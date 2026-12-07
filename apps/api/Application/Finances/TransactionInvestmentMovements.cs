using Orbit.Api.Application.Investments;
using Orbit.Api.Domain;
using Orbit.Api.Domain.Finances;
using Orbit.Api.Domain.Investments;

namespace Orbit.Api.Application.Finances;

/// <summary>
/// Keeps the investment movement a transaction records in step with it: a purchase or sale for an investment
/// followed by its trades, a deposit or withdrawal for one followed by its balance. The movement takes the
/// transaction's id (with a prefix) and day; it is rebuilt from the transaction on every save, so the transaction
/// is the one place it is edited.
/// </summary>
public sealed class TransactionInvestmentMovements(IInvestmentRepository investments)
{
    /// <summary>
    /// Records the movement of the saved transaction and removes the one it recorded before, if any.
    /// </summary>
    /// <example><code>await movements.SyncAsync(previous, saved, ct);</code></example>
    public async Task SyncAsync(MoneyTransaction? previous, MoneyTransaction saved, CancellationToken cancellationToken)
    {
        if (previous?.Investment is not null) await RemoveAsync(previous, cancellationToken);
        if (saved.Investment is not { } link) return;
        var investment = await investments.FindAsync(link.InvestmentId, cancellationToken)
            ?? throw ResourceNotFoundException.For("investment", link.InvestmentId);
        if (investment.Tracking == InvestmentTracking.Balance) await RecordEntryAsync(saved, cancellationToken);
        else await RecordTradeAsync(saved, link, cancellationToken);
    }

    /// <summary>
    /// Removes the movement the transaction recorded. A purchase that later sales depend on is kept.
    /// </summary>
    /// <example><code>await movements.RemoveAsync(transaction, ct);</code></example>
    public async Task RemoveAsync(MoneyTransaction transaction, CancellationToken cancellationToken)
    {
        var movementId = transaction.InvestmentMovementId;
        await investments.DeleteBalanceEntryAsync(movementId, cancellationToken);
        var trade = await investments.FindTradeAsync(movementId, cancellationToken);
        if (trade is null) return;
        await RequireHistoryAsync(trade.InvestmentId, movementId, null, cancellationToken);
        await investments.DeleteTradeAsync(movementId, cancellationToken);
    }

    /// <summary>
    /// Refuses a change made outside the transaction to a movement that a transaction records.
    /// </summary>
    /// <example><code>TransactionInvestmentMovements.RequireNotFromTransaction("tx-a1", "trade"); // throws</code></example>
    public static void RequireNotFromTransaction(string movementId, string movementName)
    {
        if (!movementId.StartsWith(MoneyTransaction.InvestmentMovementIdPrefix, StringComparison.Ordinal)) return;
        throw new ConflictException(
            $"Expected {movementName} {ReceivedValue.Quote(movementId)} to be changed through the transaction that recorded it, received a direct change");
    }

    private async Task RecordEntryAsync(MoneyTransaction transaction, CancellationToken cancellationToken)
    {
        var kind = transaction.IsIncome ? BalanceEntryKind.Withdrawal : BalanceEntryKind.Deposit;
        var entry = BalanceEntry.Create(
            transaction.InvestmentMovementId, transaction.Investment!.InvestmentId, transaction.Date, kind,
            Math.Abs(transaction.AmountCents));
        await investments.SaveBalanceEntryAsync(entry, cancellationToken);
    }

    private async Task RecordTradeAsync(MoneyTransaction transaction, InvestmentLink link, CancellationToken cancellationToken)
    {
        if (!link.IsTrade)
        {
            throw new DomainRuleException(
                $"Expected the units and unit price of the purchase or sale in investment {ReceivedValue.Quote(link.InvestmentId)}, received neither");
        }
        var trade = InvestmentTrade.Create(
            transaction.InvestmentMovementId, link.InvestmentId, transaction.Date,
            transaction.IsIncome ? TradeKind.Sell : TradeKind.Buy, link.QuantityThousandths!.Value, link.UnitPriceCents!.Value);
        await RequireHistoryAsync(trade.InvestmentId, trade.Id, trade, cancellationToken);
        await investments.SaveTradeAsync(trade, cancellationToken);
    }

    // Replays the investment's trades with the movement replaced (or left out), so no sale takes more than was held.
    private async Task RequireHistoryAsync(
        string investmentId, string movementId, InvestmentTrade? replacement, CancellationToken cancellationToken)
    {
        var others = (await investments.ListTradesAsync(cancellationToken))
            .Where(stored => stored.InvestmentId == investmentId && stored.Id != movementId);
        try
        {
            Position.Replay(investmentId, replacement is null ? others : others.Append(replacement));
        }
        catch (DomainRuleException exception)
        {
            throw new ConflictException(
                $"Expected the trades of investment {ReceivedValue.Quote(investmentId)} to never sell more than was held once trade {ReceivedValue.Quote(movementId)} changes, found otherwise: {exception.Message}");
        }
    }
}
