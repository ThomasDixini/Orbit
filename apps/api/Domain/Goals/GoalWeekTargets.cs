using System.Globalization;

namespace Orbit.Api.Domain.Goals;

/// <summary>
/// The target a weekly goal has in the weeks the rotation follows a routine: e.g. "Drawing" 3 times in
/// "Normal" weeks, none in "Intense" ones (a target of zero) and 2 in "Light" ones. The goal's own target
/// applies in every other week.
/// </summary>
/// <param name="RoutineId">The routine that marks the kind of week.</param>
/// <param name="Target">Repetitions in those weeks; zero means no goal that week.</param>
public sealed record GoalWeekTarget(string RoutineId, int Target);

/// <summary>
/// A goal's targets per kind of week, at most one per routine, kept in the order they were given. Compared
/// by value, so a retried create with the same targets is recognised as the same goal.
/// </summary>
public sealed class GoalWeekTargets : IEquatable<GoalWeekTargets>
{
    public const int MaxCount = 12;
    private const char Separator = ',';
    private const char PairSeparator = ':';

    public IReadOnlyList<GoalWeekTarget> Items { get; }

    private GoalWeekTargets(IReadOnlyList<GoalWeekTarget> items)
    {
        Items = items;
    }

    /// <summary>No target per kind of week: the goal's own target applies every week.</summary>
    public static GoalWeekTargets None { get; } = new([]);

    public bool IsEmpty => Items.Count == 0;

    /// <summary>
    /// Builds valid targets: at most 12, routine ids that are ids and appear once, and targets from zero
    /// to <see cref="Goal.MaxTarget"/>.
    /// </summary>
    /// <example><code>GoalWeekTargets.Create([new("normal", 3), new("intense", 0)]).Items.Count; // 2</code></example>
    public static GoalWeekTargets Create(IEnumerable<GoalWeekTarget> targets)
    {
        var items = targets.Select(RequireValid).ToList();
        if (items.Count > MaxCount)
        {
            throw new DomainRuleException($"Expected at most {MaxCount} targets per kind of week, received {items.Count}");
        }
        RequireOnePerRoutine(items);
        return items.Count == 0 ? None : new GoalWeekTargets(items);
    }

    /// <summary>
    /// Reads targets stored by <see cref="ToString"/>, without today's rules.
    /// </summary>
    /// <example><code>GoalWeekTargets.Parse("normal:3,intense:0").Items[1].Target; // 0</code></example>
    public static GoalWeekTargets Parse(string stored)
    {
        if (string.IsNullOrEmpty(stored)) return None;
        var items = stored.Split(Separator).Select(ParsePair).ToList();
        return new GoalWeekTargets(items);
    }

    /// <summary>
    /// The stored shape, routine and target pairs such as <c>normal:3,intense:0</c>; empty when there are none.
    /// </summary>
    /// <example><code>GoalWeekTargets.Create([new("light", 2)]).ToString(); // "light:2"</code></example>
    public override string ToString() =>
        string.Join(Separator, Items.Select(item =>
            $"{item.RoutineId}{PairSeparator}{item.Target.ToString(CultureInfo.InvariantCulture)}"));

    public bool Equals(GoalWeekTargets? other) => other is not null && Items.SequenceEqual(other.Items);

    public override bool Equals(object? obj) => Equals(obj as GoalWeekTargets);

    public override int GetHashCode() => ToString().GetHashCode(StringComparison.Ordinal);

    private static GoalWeekTarget RequireValid(GoalWeekTarget target)
    {
        var routineId = EntityId.Require(target.RoutineId, "week target routine id");
        if (target.Target is < 0 or > Goal.MaxTarget)
        {
            throw new DomainRuleException(
                $"Expected the target for the weeks of \"{routineId}\" to be between 0 and {Goal.MaxTarget}, received {target.Target}");
        }
        return target with { RoutineId = routineId };
    }

    private static void RequireOnePerRoutine(IReadOnlyList<GoalWeekTarget> items)
    {
        var repeated = items.GroupBy(item => item.RoutineId).FirstOrDefault(group => group.Count() > 1);
        if (repeated is null) return;
        throw new DomainRuleException(
            $"Expected one target per kind of week, received \"{repeated.Key}\" more than once");
    }

    private static GoalWeekTarget ParsePair(string pair)
    {
        var parts = pair.Split(PairSeparator);
        return new GoalWeekTarget(parts[0], int.Parse(parts[1], CultureInfo.InvariantCulture));
    }
}
