using Microsoft.Data.Sqlite;
using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Infrastructure.Sqlite;

/// <summary>
/// Turns <c>job_postings</c> rows into postings, with the same column conventions as
/// <see cref="SqliteJobRows"/>: enums as names, timestamps as UTC round-trip text, days as yyyy-MM-dd.
/// </summary>
internal static class SqliteJobPostingRows
{
    internal const string PostingColumns =
        "id, title, company, source, work_mode, url, summary, seniority, country, language, " +
        "salary_min, salary_max, salary_currency, salary_period, seen_on, created_at, updated_at";

    internal const string RequirementColumns = "posting_id, name, level";

    internal static JobPosting ToPosting(SqliteDataReader reader, ILookup<string, SkillRequirement> requirements)
    {
        var id = reader.GetString(0);
        return JobPosting.Restore(
            id, ToDetails(reader, requirements[id].ToArray()), ToProfile(reader),
            SqliteJobRows.ToDay(reader.GetString(14)),
            SqliteJobRows.ToTime(reader.GetString(15)), SqliteJobRows.ToTime(reader.GetString(16)));
    }

    private static JobDetails ToDetails(SqliteDataReader reader, IReadOnlyList<SkillRequirement> requirements) =>
        JobDetails.Restore(
            reader.GetString(1), reader.GetString(2),
            SqliteJobRows.ToEnum<JobSource>(reader.GetString(3), "source"),
            SqliteJobRows.ToEnum<WorkMode>(reader.GetString(4), "work mode"),
            reader.IsDBNull(5) ? null : reader.GetString(5), reader.GetString(6), requirements);

    private static PostingProfile ToProfile(SqliteDataReader reader) =>
        PostingProfile.Restore(
            SqliteJobRows.ToEnum<Seniority>(reader.GetString(7), "seniority"),
            reader.GetString(8), reader.GetString(9), ToSalary(reader));

    // The four salary columns are written together, so the minimum alone tells whether there is a salary.
    private static SalaryRange? ToSalary(SqliteDataReader reader)
    {
        if (reader.IsDBNull(10)) return null;
        return SalaryRange.Restore(
            reader.GetInt32(10), reader.GetInt32(11), reader.GetString(12),
            SqliteJobRows.ToEnum<PayPeriod>(reader.GetString(13), "salary period"));
    }
}
