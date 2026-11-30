namespace Orbit.Api.Domain.Routines;

/// <summary>
/// Extra minutes a routine block got on one day only, such as an optional half hour of study. The
/// routine itself never changes.
/// </summary>
public sealed class BlockExtension
{
    public const int MaxMinutes = 240;

    public string RoutineId { get; }
    public string BlockId { get; }
    public DateOnly Date { get; }
    public int Minutes { get; }

    private BlockExtension(string routineId, string blockId, DateOnly date, int minutes)
    {
        RoutineId = routineId;
        BlockId = blockId;
        Date = date;
        Minutes = minutes;
    }

    /// <summary>
    /// Builds a valid extension.
    /// </summary>
    /// <example><code>BlockExtension.Create("weekdays", "csharp", new DateOnly(2026, 10, 27), 30);</code></example>
    public static BlockExtension Create(string routineId, string blockId, DateOnly date, int minutes)
    {
        return new BlockExtension(
            EntityId.Require(routineId, "routine id"),
            EntityId.Require(blockId, "block id"),
            date,
            RequireMinutes(minutes));
    }

    /// <summary>
    /// Rebuilds a stored extension as it was saved, without today's rules.
    /// </summary>
    /// <example><code>BlockExtension.Restore("weekdays", "csharp", day, 30);</code></example>
    internal static BlockExtension Restore(string routineId, string blockId, DateOnly date, int minutes) =>
        new(routineId, blockId, date, minutes);

    private static int RequireMinutes(int minutes)
    {
        if (minutes is < 1 or > MaxMinutes)
        {
            throw new DomainRuleException($"Expected an extension from 1 to {MaxMinutes} minutes, received {minutes}");
        }
        return minutes;
    }
}
