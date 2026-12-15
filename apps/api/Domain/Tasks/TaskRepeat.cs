namespace Orbit.Api.Domain.Tasks;

/// <summary>How often a task shows up on the Today list.</summary>
public enum TaskRepeat
{
    /// <summary>A single day, given by the task's date.</summary>
    Once,

    /// <summary>Every day.</summary>
    Daily,

    /// <summary>On the task's weekdays.</summary>
    Weekly,

    /// <summary>Every month on the day of the month of the task's date, from that date on.</summary>
    Monthly,

    /// <summary>Every year on the month and day of the task's date, from that date on.</summary>
    Yearly,
}
