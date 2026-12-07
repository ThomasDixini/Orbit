using Orbit.Api.Domain.Finances;

namespace Orbit.Api.Application.Finances;

/// <summary>Port to the storage of sinking funds.</summary>
public interface ISinkingFundRepository
{
    /// <summary>The sinking fund with this id, or null when there is none.</summary>
    Task<SinkingFund?> FindAsync(string id, CancellationToken cancellationToken);

    /// <summary>Every sinking fund, the next due date first and then by description.</summary>
    Task<IReadOnlyList<SinkingFund>> ListAsync(CancellationToken cancellationToken);

    /// <summary>The sinking funds whose next due date is on or before the day.</summary>
    Task<IReadOnlyList<SinkingFund>> ListDueOnOrBeforeAsync(DateOnly day, CancellationToken cancellationToken);

    /// <summary>Stores the sinking fund, replacing a stored one with the same id.</summary>
    Task SaveAsync(SinkingFund fund, CancellationToken cancellationToken);

    /// <summary>Removes the sinking fund and its cycle ends; an unknown id is ignored.</summary>
    Task DeleteAsync(string id, CancellationToken cancellationToken);

    /// <summary>Whether any sinking fund was filed under the finance category.</summary>
    Task<bool> AnyInCategoryAsync(string categoryId, CancellationToken cancellationToken);

    /// <summary>Every cycle end of every fund, the earliest due date first.</summary>
    Task<IReadOnlyList<SinkingFundClosure>> ListClosuresAsync(CancellationToken cancellationToken);

    /// <summary>The end of the fund's cycle due on the day, or null when there is none.</summary>
    Task<SinkingFundClosure?> FindClosureAsync(string fundId, DateOnly dueDate, CancellationToken cancellationToken);

    /// <summary>Stores a cycle end unless one is stored for the same fund and day, which keeps its choice.</summary>
    Task AddClosureAsync(SinkingFundClosure closure, CancellationToken cancellationToken);

    /// <summary>Stores the cycle end, replacing the one stored for the same fund and day.</summary>
    Task SaveClosureAsync(SinkingFundClosure closure, CancellationToken cancellationToken);
}
