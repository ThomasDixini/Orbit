using Orbit.Api.Application.Finances;
using Orbit.Api.Domain.Finances;

namespace Orbit.Api.Tests.Fakes;

/// <summary>Income split moves kept in a list, for use case tests.</summary>
internal sealed class InMemoryIncomeSplitMoveRepository : IIncomeSplitMoveRepository
{
    private readonly List<IncomeSplitMove> _moves = [];

    public Task<IReadOnlyList<IncomeSplitMove>> ListAsync(string month, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<IncomeSplitMove>>(_moves.Where(move => move.Month == month).ToList());

    public Task SaveAsync(IncomeSplitMove move, CancellationToken cancellationToken)
    {
        _moves.RemoveAll(stored => stored.Id == move.Id);
        _moves.Add(move);
        return Task.CompletedTask;
    }

    public Task DeleteAsync(string id, CancellationToken cancellationToken)
    {
        _moves.RemoveAll(stored => stored.Id == id);
        return Task.CompletedTask;
    }
}
