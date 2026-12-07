using System.Globalization;
using Orbit.Api.Application.Finances;
using Orbit.Api.Domain.Finances;
using Microsoft.Data.Sqlite;

namespace Orbit.Api.Infrastructure.Sqlite;

/// <summary>
/// Money transactions stored in the <c>transactions</c> table, dated as <c>YYYY-MM-DD</c> text so date
/// order and text order agree.
/// </summary>
public sealed class SqliteMoneyTransactionRepository(SqliteConnectionFactory connections) : IMoneyTransactionRepository
{
    private const string DateFormat = "yyyy-MM-dd";
    private const string SelectColumns =
        """
        SELECT id, date, description, category_id, account_id, amount_cents, sinking_fund_id,
            investment_id, investment_quantity_thousandths, investment_unit_price_cents
        FROM transactions
        """;

    public async Task<IReadOnlyList<MoneyTransaction>> ListOnAccountAsync(
        string accountId, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        return await SqliteCommands.QueryAsync(
            lease.Connection,
            $"{SelectColumns} WHERE user_id = $user AND account_id = $accountId ORDER BY date, rowid",
            ToTransaction,
            cancellationToken,
            ("$user", connections.UserId), ("$accountId", accountId));
    }

    public async Task<MoneyTransaction?> FindAsync(string transactionId, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        var rows = await SqliteCommands.QueryAsync(
            lease.Connection,
            $"{SelectColumns} WHERE user_id = $user AND id = $id",
            ToTransaction,
            cancellationToken,
            ("$user", connections.UserId), ("$id", transactionId));
        return rows.FirstOrDefault();
    }

    public async Task<IReadOnlyList<MoneyTransaction>> ListInMonthAsync(
        TransactionMonth month, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        // rowid follows creation; the upsert in SaveAsync keeps it, so an edit does not move the row.
        return await SqliteCommands.QueryAsync(
            lease.Connection,
            $"""
            {SelectColumns}
            WHERE user_id = $user AND date >= $from AND date < $until ORDER BY date DESC, rowid DESC
            """,
            ToTransaction,
            cancellationToken,
            ("$user", connections.UserId), ("$from", ToText(month.FirstDay)), ("$until", ToText(month.NextFirstDay)));
    }

    public async Task SaveAsync(MoneyTransaction transaction, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        // Not INSERT OR REPLACE: that deletes and re-inserts the row, giving it a new rowid.
        await SqliteCommands.ExecuteAsync(
            lease.Connection,
            """
            INSERT INTO transactions (user_id, id, date, description, category_id, account_id, amount_cents,
                sinking_fund_id, investment_id, investment_quantity_thousandths, investment_unit_price_cents)
            VALUES ($user, $id, $date, $description, $categoryId, $accountId, $amountCents,
                $fundId, $investmentId, $quantity, $unitPrice)
            ON CONFLICT (user_id, id) DO UPDATE SET
                date = excluded.date, description = excluded.description, category_id = excluded.category_id,
                account_id = excluded.account_id, amount_cents = excluded.amount_cents,
                sinking_fund_id = excluded.sinking_fund_id, investment_id = excluded.investment_id,
                investment_quantity_thousandths = excluded.investment_quantity_thousandths,
                investment_unit_price_cents = excluded.investment_unit_price_cents
            """,
            cancellationToken,
            ("$user", connections.UserId), ("$id", transaction.Id), ("$date", ToText(transaction.Date)), ("$description", transaction.Description),
            ("$categoryId", transaction.CategoryId), ("$accountId", transaction.AccountId),
            ("$amountCents", transaction.AmountCents), ("$fundId", transaction.SinkingFundId),
            ("$investmentId", transaction.Investment?.InvestmentId),
            ("$quantity", transaction.Investment?.QuantityThousandths),
            ("$unitPrice", transaction.Investment?.UnitPriceCents));
    }

    public async Task DeleteAsync(string transactionId, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        await SqliteCommands.ExecuteAsync(
            lease.Connection,
            "DELETE FROM transactions WHERE user_id = $user AND id = $id",
            cancellationToken,
            ("$user", connections.UserId), ("$id", transactionId));
    }

    public async Task<long> SumAsync(string accountId, DateOnly from, DateOnly until, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        var sums = await SqliteCommands.QueryAsync(
            lease.Connection,
            """
            SELECT COALESCE(SUM(amount_cents), 0) FROM transactions
            WHERE user_id = $user AND account_id = $accountId AND date >= $from AND date < $until
            """,
            reader => reader.GetInt64(0),
            cancellationToken,
            ("$user", connections.UserId), ("$accountId", accountId), ("$from", ToText(from)), ("$until", ToText(until)));
        return sums[0];
    }

    public async Task<bool> AnyOnAccountAsync(string accountId, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        var found = await SqliteCommands.QueryAsync(
            lease.Connection,
            "SELECT EXISTS (SELECT 1 FROM transactions WHERE user_id = $user AND account_id = $accountId)",
            reader => reader.GetBoolean(0),
            cancellationToken,
            ("$user", connections.UserId), ("$accountId", accountId));
        return found[0];
    }

    public async Task<bool> AnyInCategoryAsync(string categoryId, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        var found = await SqliteCommands.QueryAsync(
            lease.Connection,
            "SELECT EXISTS (SELECT 1 FROM transactions WHERE user_id = $user AND category_id = $categoryId)",
            reader => reader.GetBoolean(0),
            cancellationToken,
            ("$user", connections.UserId), ("$categoryId", categoryId));
        return found[0];
    }

    public async Task<IReadOnlyList<MoneyTransaction>> ListInSinkingFundsAsync(CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        return await SqliteCommands.QueryAsync(
            lease.Connection,
            $"{SelectColumns} WHERE user_id = $user AND sinking_fund_id IS NOT NULL ORDER BY date, rowid",
            ToTransaction,
            cancellationToken,
            ("$user", connections.UserId));
    }

    public async Task UnlinkSinkingFundAsync(string fundId, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        await SqliteCommands.ExecuteAsync(
            lease.Connection,
            "UPDATE transactions SET sinking_fund_id = NULL WHERE user_id = $user AND sinking_fund_id = $fundId",
            cancellationToken,
            ("$user", connections.UserId), ("$fundId", fundId));
    }

    private static MoneyTransaction ToTransaction(SqliteDataReader reader)
    {
        return MoneyTransaction.Restore(
            reader.GetString(0),
            DateOnly.ParseExact(reader.GetString(1), DateFormat, CultureInfo.InvariantCulture),
            reader.GetString(2),
            reader.GetString(3),
            reader.GetString(4),
            reader.GetInt64(5),
            reader.IsDBNull(6) ? null : reader.GetString(6),
            ToInvestmentLink(reader));
    }

    private static InvestmentLink? ToInvestmentLink(SqliteDataReader reader)
    {
        if (reader.IsDBNull(7)) return null;
        return InvestmentLink.Create(
            reader.GetString(7),
            reader.IsDBNull(8) ? null : reader.GetInt64(8),
            reader.IsDBNull(9) ? null : reader.GetInt64(9));
    }

    private static string ToText(DateOnly day) => day.ToString(DateFormat, CultureInfo.InvariantCulture);
}
