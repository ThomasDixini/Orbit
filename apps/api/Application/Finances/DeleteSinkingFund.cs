using Orbit.Api.Domain;

namespace Orbit.Api.Application.Finances;

/// <summary>Deletes one sinking fund; deleting one already gone succeeds, so retries are harmless.</summary>
public sealed class DeleteSinkingFund(
    ISinkingFundRepository funds, IMoneyTransactionRepository transactions, IUnitOfWork unitOfWork)
{
    /// <summary>
    /// Validates the id and removes the fund if it exists. Bills it already created stay, and so do the
    /// transactions set aside for it, no longer linked to any fund.
    /// </summary>
    /// <example><code>await deleteSinkingFund.ExecuteAsync("f1", ct);</code></example>
    public Task ExecuteAsync(string id, CancellationToken cancellationToken)
    {
        var fundId = EntityId.Require(id, "sinking fund id");
        return unitOfWork.RunAsync(
            async () =>
            {
                await transactions.UnlinkSinkingFundAsync(fundId, cancellationToken);
                await funds.DeleteAsync(fundId, cancellationToken);
            },
            cancellationToken);
    }
}
