namespace Orbit.Api.Domain.Routines;

/// <summary>
/// One stretch of the rotation: the routines followed for a number of weeks in a row. A step may hold
/// several routines, such as one for weekdays and one for the weekend of the same kind of week; when two
/// of them share a weekday, the one listed first applies that day.
/// </summary>
public sealed class RotationStep
{
    public const int MaxWeeks = 12;
    public const int MaxRoutines = 7;

    /// <summary>The step's routines in the order they win a weekday; never empty.</summary>
    public IReadOnlyList<string> RoutineIds { get; }
    public int Weeks { get; }

    private RotationStep(IReadOnlyList<string> routineIds, int weeks)
    {
        RoutineIds = routineIds;
        Weeks = weeks;
    }

    /// <summary>
    /// Builds a valid step: 1 to 7 distinct routine ids and 1 to 12 weeks.
    /// </summary>
    /// <example><code>RotationStep.Create(["normal", "normal-weekend"], 2).RoutineIds.Count; // 2</code></example>
    public static RotationStep Create(IEnumerable<string> routineIds, int weeks)
    {
        return new RotationStep(RequireRoutineIds(routineIds.ToList()), RequireWeeks(weeks));
    }

    /// <summary>
    /// Rebuilds a stored step as it was saved, without today's rules.
    /// </summary>
    /// <example><code>RotationStep.Restore(["normal"], 2);</code></example>
    internal static RotationStep Restore(IEnumerable<string> routineIds, int weeks) => new(routineIds.ToList(), weeks);

    private static int RequireWeeks(int weeks)
    {
        if (weeks is < 1 or > MaxWeeks)
        {
            throw new DomainRuleException(
                $"Expected a rotation step to last from 1 to {MaxWeeks} weeks, received {weeks}");
        }
        return weeks;
    }

    private static List<string> RequireRoutineIds(IReadOnlyList<string> routineIds)
    {
        if (routineIds.Count is < 1 or > MaxRoutines)
        {
            throw new DomainRuleException(
                $"Expected a rotation step to follow from 1 to {MaxRoutines} routines, received {routineIds.Count}");
        }
        var ids = routineIds.Select(id => EntityId.Require(id, "rotation step routine id")).ToList();
        var repeated = ids.GroupBy(id => id).FirstOrDefault(group => group.Count() > 1);
        if (repeated is not null)
        {
            throw new DomainRuleException(
                $"Expected every routine of a rotation step once, received \"{repeated.Key}\" more than once");
        }
        return ids;
    }
}
