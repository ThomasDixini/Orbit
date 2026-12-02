using Orbit.Api.Domain.Finances;

namespace Orbit.Api.Application.Finances;

/// <summary>Stores the money moved between income split parts for one month.</summary>
public interface IIncomeSplitMoveRepository
{
    /// <summary>The moves of a <c>yyyy-MM</c> month, oldest first. <c>await moves.ListAsync("2026-11", ct)</c></summary>
    Task<IReadOnlyList<IncomeSplitMove>> ListAsync(string month, CancellationToken cancellationToken);

    /// <summary>Stores a move, replacing the one with the same id. <c>await moves.SaveAsync(move, ct)</c></summary>
    Task SaveAsync(IncomeSplitMove move, CancellationToken cancellationToken);

    /// <summary>Removes a move, if there is one with the id. <c>await moves.DeleteAsync("m1", ct)</c></summary>
    Task DeleteAsync(string id, CancellationToken cancellationToken);
}
