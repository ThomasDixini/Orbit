namespace Orbit.Api.Domain.Goals;

/// <summary>Everything the user decides when setting a goal, before any progress exists.</summary>
public sealed record GoalDefinition(
    string Id,
    string CategoryId,
    string Title,
    GoalType Type,
    GoalPeriod Period,
    int Target,
    string? Unit,
    DateOnly? Deadline,
    GoalTracking Tracking = GoalTracking.Manual)
{
    /// <summary>Targets that replace <see cref="Target"/> in some kinds of week; only on weekly frequency goals.</summary>
    public GoalWeekTargets WeekTargets { get; init; } = GoalWeekTargets.None;
}
