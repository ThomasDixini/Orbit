using Orbit.Api.Application.Investments;
using Orbit.Api.Domain.Finances;

namespace Orbit.Api.Application.Finances;

/// <summary>The investment a transaction moves: units and unit price for a trade-tracked one, neither otherwise.</summary>
public sealed record InvestmentLinkCommand(string InvestmentId, long? QuantityThousandths = null, long? UnitPriceCents = null)
{
    public InvestmentLink ToLink() => InvestmentLink.Create(InvestmentId, QuantityThousandths, UnitPriceCents);
}

public sealed record SaveTransactionCommand(
    string Id, DateOnly Date, string Description, string CategoryId, string AccountId, long AmountCents,
    string? SinkingFundId = null, InvestmentLinkCommand? Investment = null);

/// <summary>
/// Creates or replaces a transaction; saving the same transaction twice leaves the same state. A transaction
/// linked to an investment records its purchase, sale, deposit or withdrawal there in the same unit of work.
/// </summary>
public sealed class SaveTransaction(
    IMoneyTransactionRepository transactions,
    IFinanceCategoryRepository categories,
    IAccountRepository accounts,
    ISinkingFundRepository funds,
    TransactionInvestmentMovements movements,
    IUnitOfWork unitOfWork)
{
    /// <summary>
    /// Validates the transaction, checks what it refers to exists and stores it with its investment movement.
    /// </summary>
    /// <example><code>await saveTransaction.ExecuteAsync(new SaveTransactionCommand("tx1", day, "Groceries", "food", "credit-card", -28640), ct);</code></example>
    public async Task<MoneyTransaction> ExecuteAsync(SaveTransactionCommand command, CancellationToken cancellationToken)
    {
        var transaction = MoneyTransaction.Create(
            command.Id, command.Date, command.Description, command.CategoryId, command.AccountId, command.AmountCents,
            command.SinkingFundId, command.Investment?.ToLink());
        await RequireCategoryAsync(transaction.CategoryId, cancellationToken);
        await RequireAccountAsync(transaction.AccountId, cancellationToken);
        await RequireFundAsync(transaction.SinkingFundId, cancellationToken);
        await unitOfWork.RunAsync(() => StoreAsync(transaction, cancellationToken), cancellationToken);
        return transaction;
    }

    private async Task StoreAsync(MoneyTransaction transaction, CancellationToken cancellationToken)
    {
        var previous = await transactions.FindAsync(transaction.Id, cancellationToken);
        await transactions.SaveAsync(transaction, cancellationToken);
        await movements.SyncAsync(previous, transaction, cancellationToken);
    }

    private async Task RequireCategoryAsync(string categoryId, CancellationToken cancellationToken)
    {
        var category = await categories.FindAsync(categoryId, cancellationToken);
        if (category is null) throw ResourceNotFoundException.For("finance category", categoryId);
    }

    private async Task RequireAccountAsync(string accountId, CancellationToken cancellationToken)
    {
        var account = await accounts.FindAsync(accountId, cancellationToken);
        if (account is null) throw ResourceNotFoundException.For("account", accountId);
    }

    private async Task RequireFundAsync(string? fundId, CancellationToken cancellationToken)
    {
        if (fundId is null) return;
        var fund = await funds.FindAsync(fundId, cancellationToken);
        if (fund is null) throw ResourceNotFoundException.For("sinking fund", fundId);
    }
}
