using System.Globalization;
using Microsoft.Data.Sqlite;
using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Infrastructure.Sqlite;

/// <summary>
/// Turns job table rows into domain objects and domain values into column text. Enums are kept as names,
/// timestamps as UTC round-trip text and status days as yyyy-MM-dd.
/// </summary>
internal static class SqliteJobRows
{
    private const string DayFormat = "yyyy-MM-dd";

    internal const string JobColumns = "id, title, company, source, work_mode, url, notes, created_at, updated_at";
    internal const string RequirementColumns = "job_id, name, level";
    internal const string StatusChangeColumns = "job_id, status, on_date";

    internal sealed record RequirementRow(string JobId, SkillRequirement Requirement);

    internal sealed record StatusChangeRow(string JobId, JobStatusChange Change);

    internal static RequirementRow ToRequirementRow(SqliteDataReader reader) =>
        new(reader.GetString(0), SkillRequirement.Restore(
            reader.GetString(1), ToEnum<RequirementLevel>(reader.GetString(2), "requirement level")));

    internal static StatusChangeRow ToStatusChangeRow(SqliteDataReader reader) =>
        new(reader.GetString(0), new JobStatusChange(
            ToEnum<JobStatus>(reader.GetString(1), "status"), ToDay(reader.GetString(2))));

    internal static JobApplication ToJob(
        SqliteDataReader reader,
        ILookup<string, SkillRequirement> requirements,
        ILookup<string, JobStatusChange> statusChanges)
    {
        var id = reader.GetString(0);
        var details = JobDetails.Restore(
            reader.GetString(1), reader.GetString(2), ToEnum<JobSource>(reader.GetString(3), "source"),
            ToEnum<WorkMode>(reader.GetString(4), "work mode"), reader.IsDBNull(5) ? null : reader.GetString(5),
            reader.GetString(6), requirements[id].ToArray());
        return JobApplication.Restore(
            id, details, statusChanges[id].ToArray(), ToTime(reader.GetString(7)), ToTime(reader.GetString(8)));
    }

    internal static string ToText(DateTimeOffset value) =>
        value.ToUniversalTime().ToString("o", CultureInfo.InvariantCulture);

    internal static string ToText(DateOnly day) => day.ToString(DayFormat, CultureInfo.InvariantCulture);

    internal static DateTimeOffset ToTime(string text) =>
        DateTimeOffset.Parse(text, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind);

    internal static DateOnly ToDay(string text) => DateOnly.ParseExact(text, DayFormat, CultureInfo.InvariantCulture);

    internal static TEnum ToEnum<TEnum>(string text, string column) where TEnum : struct, Enum
    {
        if (Enum.IsDefined(typeof(TEnum), text)) return Enum.Parse<TEnum>(text);
        throw new InvalidOperationException(
            $"Expected the job {column} to be one of {string.Join(", ", Enum.GetNames<TEnum>())}, received '{text}'");
    }
}
