namespace Orbit.Api.Domain.Routines;

/// <summary>
/// How many minutes earlier a routine block happens on one day only: it keeps its length and the
/// other blocks keep their hours. The routine itself never changes.
/// </summary>
public sealed class BlockAdvance
{
    public const int MaxMinutes = 240;

    public string RoutineId { get; }
    public string BlockId { get; }
    public DateOnly Date { get; }
    public int Minutes { get; }

    private BlockAdvance(string routineId, string blockId, DateOnly date, int minutes)
    {
        RoutineId = routineId;
        BlockId = blockId;
        Date = date;
        Minutes = minutes;
    }

    /// <summary>
    /// Builds a valid advance.
    /// </summary>
    /// <example><code>BlockAdvance.Create("weekdays", "csharp", new DateOnly(2026, 10, 27), 30);</code></example>
    public static BlockAdvance Create(string routineId, string blockId, DateOnly date, int minutes)
    {
        return new BlockAdvance(
            EntityId.Require(routineId, "routine id"),
            EntityId.Require(blockId, "block id"),
            date,
            RequireMinutes(minutes));
    }

    /// <summary>
    /// Rebuilds a stored advance as it was saved, without today's rules.
    /// </summary>
    /// <example><code>BlockAdvance.Restore("weekdays", "csharp", day, 30);</code></example>
    internal static BlockAdvance Restore(string routineId, string blockId, DateOnly date, int minutes) =>
        new(routineId, blockId, date, minutes);

    private static int RequireMinutes(int minutes)
    {
        if (minutes is < 1 or > MaxMinutes)
        {
            throw new DomainRuleException($"Expected an advance from 1 to {MaxMinutes} minutes, received {minutes}");
        }
        return minutes;
    }
}
