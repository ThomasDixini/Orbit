using Orbit.Api.Domain.Finances;

namespace Orbit.Api.Application.Finances;

public sealed record SaveIncomeSplitMoveCommand(
    string Id, string Month, string FromPartId, string ToPartId, long AmountCents);

/// <summary>Moves money between two parts for one month; saving the same move twice leaves the same state.</summary>
public sealed class SaveIncomeSplitMove(IIncomeSplitMoveRepository moves, IIncomeSplitRepository plans)
{
    /// <summary>
    /// Validates the move, checks both parts are in the saved plan and stores it.
    /// </summary>
    /// <example><code>await saveIncomeSplitMove.ExecuteAsync(new SaveIncomeSplitMoveCommand("m1", "2026-11", "fun", "invest", 20000), ct);</code></example>
    public async Task<IncomeSplitMove> ExecuteAsync(SaveIncomeSplitMoveCommand command, CancellationToken cancellationToken)
    {
        var move = IncomeSplitMove.Create(
            command.Id, command.Month, command.FromPartId, command.ToPartId, command.AmountCents);
        var plan = await plans.GetAsync(cancellationToken);
        RequirePart(plan, move.FromPartId);
        RequirePart(plan, move.ToPartId);
        await moves.SaveAsync(move, cancellationToken);
        return move;
    }

    private static void RequirePart(IncomeSplit plan, string partId)
    {
        if (plan.Parts.Any(part => part.Id == partId)) return;
        throw ResourceNotFoundException.For("income split part", partId);
    }
}
