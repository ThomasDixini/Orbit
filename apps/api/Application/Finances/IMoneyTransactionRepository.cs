using Orbit.Api.Domain.Finances;

namespace Orbit.Api.Application.Finances;

/// <summary>Port to the storage of money transactions.</summary>
public interface IMoneyTransactionRepository
{
    /// <summary>
    /// The transactions dated in the month, newest day first and, within a day, the most recently
    /// created first.
    /// </summary>
    Task<IReadOnlyList<MoneyTransaction>> ListInMonthAsync(TransactionMonth month, CancellationToken cancellationToken);

    /// <summary>Every transaction recorded on the account, oldest day first.</summary>
    Task<IReadOnlyList<MoneyTransaction>> ListOnAccountAsync(string accountId, CancellationToken cancellationToken);

    /// <summary>The transaction with the id, or null when there is none.</summary>
    Task<MoneyTransaction?> FindAsync(string transactionId, CancellationToken cancellationToken);

    /// <summary>Stores the transaction, replacing a stored one with the same id without moving it.</summary>
    Task SaveAsync(MoneyTransaction transaction, CancellationToken cancellationToken);

    /// <summary>Removes the transaction; an unknown id is ignored.</summary>
    Task DeleteAsync(string transactionId, CancellationToken cancellationToken);

    /// <summary>
    /// The signed sum of the account's transactions dated from <paramref name="from"/> up to the day
    /// before <paramref name="until"/>; zero when there are none.
    /// </summary>
    Task<long> SumAsync(string accountId, DateOnly from, DateOnly until, CancellationToken cancellationToken);

    /// <summary>Whether any transaction was recorded on the account.</summary>
    Task<bool> AnyOnAccountAsync(string accountId, CancellationToken cancellationToken);

    /// <summary>Whether any transaction was filed under the finance category.</summary>
    Task<bool> AnyInCategoryAsync(string categoryId, CancellationToken cancellationToken);

    /// <summary>Every transaction that went to or came from a sinking fund, oldest day first.</summary>
    Task<IReadOnlyList<MoneyTransaction>> ListInSinkingFundsAsync(CancellationToken cancellationToken);

    /// <summary>Unlinks every transaction from the sinking fund, keeping the transactions themselves.</summary>
    Task UnlinkSinkingFundAsync(string fundId, CancellationToken cancellationToken);
}
