using Orbit.Api.Domain;
using Orbit.Api.Domain.Finances;

namespace Orbit.Api.Application.Finances;

/// <summary>
/// Deletes a transaction, and the investment movement it recorded; deleting one already gone succeeds, so
/// retries are harmless.
/// </summary>
public sealed class DeleteTransaction(
    IMoneyTransactionRepository transactions, TransactionInvestmentMovements movements, IUnitOfWork unitOfWork)
{
    /// <summary>
    /// Validates the id and removes the transaction, with its investment movement, if it exists.
    /// </summary>
    /// <example><code>await deleteTransaction.ExecuteAsync("tx1", ct);</code></example>
    public async Task ExecuteAsync(string transactionId, CancellationToken cancellationToken)
    {
        var id = EntityId.Require(transactionId, "transaction id");
        var transaction = await transactions.FindAsync(id, cancellationToken);
        if (transaction is null) return;
        await unitOfWork.RunAsync(() => RemoveAsync(transaction, cancellationToken), cancellationToken);
    }

    private async Task RemoveAsync(MoneyTransaction transaction, CancellationToken cancellationToken)
    {
        if (transaction.Investment is not null) await movements.RemoveAsync(transaction, cancellationToken);
        await transactions.DeleteAsync(transaction.Id, cancellationToken);
    }
}
