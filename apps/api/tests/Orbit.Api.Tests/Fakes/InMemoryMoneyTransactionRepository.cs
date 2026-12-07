using Orbit.Api.Application.Finances;
using Orbit.Api.Domain.Finances;

namespace Orbit.Api.Tests.Fakes;

/// <summary>Transaction storage kept in a list (in creation order), for use case tests.</summary>
internal sealed class InMemoryMoneyTransactionRepository : IMoneyTransactionRepository
{
    private readonly List<MoneyTransaction> _transactions = [];

    public Task<IReadOnlyList<MoneyTransaction>> ListInMonthAsync(
        TransactionMonth month, CancellationToken cancellationToken)
    {
        var inMonth = _transactions
            .Select((transaction, position) => (transaction, position))
            .Where(entry => entry.transaction.Date >= month.FirstDay && entry.transaction.Date < month.NextFirstDay)
            .OrderByDescending(entry => entry.transaction.Date)
            .ThenByDescending(entry => entry.position)
            .Select(entry => entry.transaction);
        return Task.FromResult<IReadOnlyList<MoneyTransaction>>(inMonth.ToList());
    }

    public Task<IReadOnlyList<MoneyTransaction>> ListOnAccountAsync(string accountId, CancellationToken cancellationToken)
    {
        var onAccount = _transactions.Where(transaction => transaction.AccountId == accountId).OrderBy(transaction => transaction.Date);
        return Task.FromResult<IReadOnlyList<MoneyTransaction>>(onAccount.ToList());
    }

    public Task<MoneyTransaction?> FindAsync(string transactionId, CancellationToken cancellationToken)
    {
        return Task.FromResult(_transactions.Find(transaction => transaction.Id == transactionId));
    }

    public Task SaveAsync(MoneyTransaction transaction, CancellationToken cancellationToken)
    {
        var index = _transactions.FindIndex(stored => stored.Id == transaction.Id);
        if (index < 0) _transactions.Add(transaction);
        else _transactions[index] = transaction;
        return Task.CompletedTask;
    }

    public Task DeleteAsync(string transactionId, CancellationToken cancellationToken)
    {
        _transactions.RemoveAll(transaction => transaction.Id == transactionId);
        return Task.CompletedTask;
    }

    public Task<long> SumAsync(string accountId, DateOnly from, DateOnly until, CancellationToken cancellationToken)
    {
        var sum = _transactions
            .Where(transaction => transaction.AccountId == accountId && transaction.Date >= from && transaction.Date < until)
            .Sum(transaction => transaction.AmountCents);
        return Task.FromResult(sum);
    }

    public Task<bool> AnyInCategoryAsync(string categoryId, CancellationToken cancellationToken)
    {
        return Task.FromResult(_transactions.Exists(transaction => transaction.CategoryId == categoryId));
    }

    public Task<bool> AnyOnAccountAsync(string accountId, CancellationToken cancellationToken)
    {
        return Task.FromResult(_transactions.Exists(transaction => transaction.AccountId == accountId));
    }

    public Task<IReadOnlyList<MoneyTransaction>> ListInSinkingFundsAsync(CancellationToken cancellationToken)
    {
        var inFunds = _transactions.Where(transaction => transaction.SinkingFundId is not null).OrderBy(transaction => transaction.Date);
        return Task.FromResult<IReadOnlyList<MoneyTransaction>>(inFunds.ToList());
    }

    public Task UnlinkSinkingFundAsync(string fundId, CancellationToken cancellationToken)
    {
        for (var index = 0; index < _transactions.Count; index++)
        {
            var transaction = _transactions[index];
            if (transaction.SinkingFundId != fundId) continue;
            _transactions[index] = MoneyTransaction.Restore(
                transaction.Id, transaction.Date, transaction.Description, transaction.CategoryId,
                transaction.AccountId, transaction.AmountCents, null, transaction.Investment);
        }
        return Task.CompletedTask;
    }
}
