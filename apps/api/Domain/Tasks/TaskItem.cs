namespace Orbit.Api.Domain.Tasks;

/// <summary>
/// A to-do on the Today list: once on a given date, every day, on some weekdays, or every month or
/// year from a given date. Named
/// TaskItem so it never shadows <see cref="System.Threading.Tasks.Task"/>.
/// </summary>
public sealed class TaskItem
{
    public const int MaxTitleLength = 80;
    private const int DaysPerWeek = 7;

    public string Id { get; }
    public string Title { get; }
    public string? CategoryId { get; }

    /// <summary>
    /// The routine block the task belongs to, if any: it then shows on the days that block's routine
    /// runs. Not checked against the routines, because a block can be given tasks before its routine is
    /// saved, and a task whose block is gone simply shows like any other.
    /// </summary>
    public string? BlockId { get; }
    public TaskRepeat Repeat { get; }

    /// <summary>Weekday indexes in ascending order, Monday = 0; only for weekly tasks.</summary>
    public IReadOnlyList<int> Days { get; }

    /// <summary>
    /// The single day of a task that happens once, or the first day of a monthly or yearly one (which
    /// repeats on that day of the month, or that day of the year).
    /// </summary>
    public DateOnly? Date { get; }

    private TaskItem(
        string id, string title, string? categoryId, TaskRepeat repeat, IReadOnlyList<int> days, DateOnly? date,
        string? blockId)
    {
        Id = id;
        Title = title;
        CategoryId = categoryId;
        BlockId = blockId;
        Repeat = repeat;
        Days = days;
        Date = date;
    }

    /// <summary>
    /// Builds a valid task: a date only for one-off, monthly and yearly tasks, weekdays only (and at least
    /// one) for weekly ones.
    /// </summary>
    /// <example><code>TaskItem.Create("t1", "Read 20 pages", "reading", TaskRepeat.Daily, [], null).Days.Count; // 0</code></example>
    public static TaskItem Create(
        string id, string title, string? categoryId, TaskRepeat repeat, IEnumerable<int> days, DateOnly? date,
        string? blockId = null)
    {
        return new TaskItem(
            EntityId.Require(id, "task id"),
            RequiredText.Require(title, MaxTitleLength, "task title"),
            categoryId is null ? null : EntityId.Require(categoryId, "task category id"),
            repeat,
            RequireDays(repeat, days),
            RequireDate(repeat, date),
            blockId is null ? null : EntityId.Require(blockId, "task block id"));
    }

    /// <summary>
    /// Rebuilds a stored task as it was saved, without today's rules, so a stricter rule never makes an
    /// old task unreadable.
    /// </summary>
    /// <example><code>TaskItem.Restore("t1", "Read 20 pages", "reading", TaskRepeat.Daily, [], null);</code></example>
    internal static TaskItem Restore(
        string id, string title, string? categoryId, TaskRepeat repeat, IEnumerable<int> days, DateOnly? date,
        string? blockId = null) =>
        new(id, title, categoryId, repeat, days.ToList(), date, blockId);

    private static List<int> RequireDays(TaskRepeat repeat, IEnumerable<int> days)
    {
        var sorted = days.Distinct().Order().ToList();
        if (repeat != TaskRepeat.Weekly) return [];
        if (sorted.Count == 0 || sorted.Exists(day => day is < 0 or >= DaysPerWeek))
        {
            throw new DomainRuleException(
                $"Expected a weekly task to repeat on weekdays from 0 (Monday) to 6 (Sunday), received [{string.Join(", ", sorted)}]");
        }
        return sorted;
    }

    private static DateOnly? RequireDate(TaskRepeat repeat, DateOnly? date)
    {
        if (repeat is not (TaskRepeat.Once or TaskRepeat.Monthly or TaskRepeat.Yearly)) return null;
        return date ?? throw new DomainRuleException(
            $"Expected a task that repeats {repeat.ToString().ToLowerInvariant()} to have a date shaped like YYYY-MM-DD, received none");
    }
}
