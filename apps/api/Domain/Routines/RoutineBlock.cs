namespace Orbit.Api.Domain.Routines;

/// <summary>
/// A slice of a routine day, optionally tied to a category so it counts toward that category's goals.
/// Blocks may overlap or run past the day: the editor warns about it but lets the user keep it.
/// </summary>
public sealed class RoutineBlock
{
    public const int MaxNameLength = 40;

    public string Id { get; }
    public string Name { get; }
    public string Start { get; }
    public string End { get; }
    public string? CategoryId { get; }

    /// <summary>
    /// Weekday indexes (Monday = 0) the block runs on, in ascending order. Empty means every day of the routine.
    /// </summary>
    public IReadOnlyList<int> Days { get; }

    private RoutineBlock(string id, string name, string start, string end, string? categoryId, IReadOnlyList<int> days)
    {
        Id = id;
        Name = name;
        Start = start;
        End = end;
        CategoryId = categoryId;
        Days = days;
    }

    /// <summary>
    /// Builds a valid block, trimming its name.
    /// </summary>
    /// <example><code>RoutineBlock.Create("drawing", "Drawing", "22:00", "23:00", null, [0, 2, 4]).Days.Count; // 3</code></example>
    public static RoutineBlock Create(
        string id, string name, string start, string end, string? categoryId, IEnumerable<int>? days = null)
    {
        return new RoutineBlock(
            EntityId.Require(id, "block id"),
            RequiredText.Require(name, MaxNameLength, "block name"),
            ClockTime.Require(start, "block start"),
            ClockTime.Require(end, "block end"),
            categoryId is null ? null : EntityId.Require(categoryId, "block category id"),
            Routine.RequireWeekdays(days ?? []));
    }

    /// <summary>
    /// Rebuilds a stored block as it was saved, without today's rules, so a stricter rule never makes an
    /// old routine unreadable.
    /// </summary>
    /// <example><code>RoutineBlock.Restore("csharp", "C# study", "13:30", "15:00", "study");</code></example>
    internal static RoutineBlock Restore(
        string id, string name, string start, string end, string? categoryId, IEnumerable<int>? days = null) =>
        new(id, name, start, end, categoryId, (days ?? []).ToList());
}
