namespace Orbit.Api.Domain.Finances;

/// <summary>Money set aside for a fund (positive) or taken back out of it (negative) on a day.</summary>
public sealed record SinkingFundMovement(DateOnly Date, long Cents);

/// <summary>A cycle end that left money beyond the bill and waits for the person to say what to do with it.</summary>
public sealed record PendingSinkingFundClosure(SinkingFundClosure Closure, long HeldCents)
{
    /// <summary>What the fund held beyond the bill on the due date.</summary>
    public long SurplusCents => HeldCents - Closure.AmountCents;
}

/// <summary>What a sinking fund really holds, from the money set aside for it and the bills it paid.</summary>
public sealed record SinkingFundLedger(long HeldCents, PendingSinkingFundClosure? Pending)
{
    /// <summary>
    /// Replays the fund's movements and cycle ends in date order. Money dated on a due date still belongs to
    /// the cycle that ends there. The earliest undecided end with a surplus is the one waiting for a choice.
    /// </summary>
    /// <example><code>SinkingFundLedger.Replay([new(day, 40000)], []).HeldCents; // 40000</code></example>
    public static SinkingFundLedger Replay(
        IEnumerable<SinkingFundMovement> movements, IEnumerable<SinkingFundClosure> closures)
    {
        var pendingMovements = new Queue<SinkingFundMovement>(movements.OrderBy(movement => movement.Date));
        long held = 0;
        PendingSinkingFundClosure? pending = null;
        foreach (var closure in closures.OrderBy(closure => closure.DueDate))
        {
            held += TakeUntil(pendingMovements, closure.DueDate);
            if (pending is null && closure.Choice is null && held > closure.AmountCents) pending = new(closure, held);
            held = closure.Apply(held);
        }
        return new SinkingFundLedger(held + pendingMovements.Sum(movement => movement.Cents), pending);
    }

    private static long TakeUntil(Queue<SinkingFundMovement> movements, DateOnly day)
    {
        long cents = 0;
        while (movements.TryPeek(out var next) && next.Date <= day) cents += movements.Dequeue().Cents;
        return cents;
    }
}
