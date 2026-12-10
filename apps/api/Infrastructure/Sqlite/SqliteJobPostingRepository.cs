using Microsoft.Data.Sqlite;
using Orbit.Api.Application.Jobs;
using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Infrastructure.Sqlite;

/// <summary>
/// Postings stored in <c>job_postings</c>, with their requirements in <c>job_posting_requirements</c>
/// ordered by <c>position</c>.
/// </summary>
public sealed class SqliteJobPostingRepository(SqliteConnectionFactory connections) : IJobPostingRepository
{
    private const string SeenSinceFilter = " AND seen_on >= $since";

    private const string RequirementsSeenSinceFilter =
        " AND posting_id IN (SELECT id FROM job_postings WHERE user_id = $user AND seen_on >= $since)";

    public async Task<JobPosting?> FindAsync(string id, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        var found = await LoadAsync(
            lease.Connection, " AND id = $id", " AND posting_id = $id", cancellationToken, ("$id", id));
        return found.SingleOrDefault();
    }

    public async Task<IReadOnlyList<JobPosting>> ListSeenSinceAsync(DateOnly since, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        return await LoadAsync(
            lease.Connection, SeenSinceFilter, RequirementsSeenSinceFilter, cancellationToken,
            ("$since", SqliteJobRows.ToText(since)));
    }

    public async Task SaveAsync(JobPosting posting, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        await lease.RunInTransactionAsync(() => WriteAsync(lease.Connection, posting, cancellationToken), cancellationToken);
    }

    public async Task DeleteAsync(string id, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        // Requirements go with it through ON DELETE CASCADE.
        await SqliteCommands.ExecuteAsync(
            lease.Connection, "DELETE FROM job_postings WHERE user_id = $user AND id = $id", cancellationToken,
            ("$user", connections.UserId), ("$id", id));
    }

    // Always two queries, whatever the number of postings; requirements are grouped in memory.
    private async Task<IReadOnlyList<JobPosting>> LoadAsync(
        SqliteConnection connection, string postingFilter, string requirementFilter,
        CancellationToken cancellationToken, params (string Name, object? Value)[] filterParameters)
    {
        var parameters = filterParameters.Prepend(("$user", (object?)connections.UserId)).ToArray();
        var requirements = await SqliteCommands.QueryAsync(
            connection,
            $"SELECT {SqliteJobPostingRows.RequirementColumns} FROM job_posting_requirements WHERE user_id = $user{requirementFilter} ORDER BY posting_id, position",
            SqliteJobRows.ToRequirementRow, cancellationToken, parameters);
        var requirementsByPosting = requirements.ToLookup(row => row.JobId, row => row.Requirement);
        return await SqliteCommands.QueryAsync(
            connection,
            $"SELECT {SqliteJobPostingRows.PostingColumns} FROM job_postings WHERE user_id = $user{postingFilter} ORDER BY seen_on DESC, id",
            reader => SqliteJobPostingRows.ToPosting(reader, requirementsByPosting), cancellationToken, parameters);
    }

    private async Task WriteAsync(SqliteConnection connection, JobPosting posting, CancellationToken cancellationToken)
    {
        await UpsertPostingAsync(connection, posting, cancellationToken);
        await SqliteCommands.ExecuteAsync(
            connection, "DELETE FROM job_posting_requirements WHERE user_id = $user AND posting_id = $id",
            cancellationToken, ("$user", connections.UserId), ("$id", posting.Id));
        await InsertRequirementsAsync(connection, posting, cancellationToken);
    }

    private Task UpsertPostingAsync(SqliteConnection connection, JobPosting posting, CancellationToken cancellationToken)
    {
        // seen_on and created_at are left out of the update so an edit never moves them.
        return SqliteCommands.ExecuteAsync(
            connection,
            """
            INSERT INTO job_postings (user_id, id, title, company, source, work_mode, url, summary, seniority, country,
                language, salary_min, salary_max, salary_currency, salary_period, seen_on, created_at, updated_at)
            VALUES ($user, $id, $title, $company, $source, $workMode, $url, $summary, $seniority, $country,
                $language, $salaryMin, $salaryMax, $salaryCurrency, $salaryPeriod, $seenOn, $createdAt, $updatedAt)
            ON CONFLICT (user_id, id) DO UPDATE SET
                title = excluded.title, company = excluded.company, source = excluded.source,
                work_mode = excluded.work_mode, url = excluded.url, summary = excluded.summary,
                seniority = excluded.seniority, country = excluded.country, language = excluded.language,
                salary_min = excluded.salary_min, salary_max = excluded.salary_max,
                salary_currency = excluded.salary_currency, salary_period = excluded.salary_period,
                updated_at = excluded.updated_at
            """,
            cancellationToken,
            [.. DetailParameters(posting), .. ProfileParameters(posting.Profile)]);
    }

    private (string Name, object? Value)[] DetailParameters(JobPosting posting)
    {
        var details = posting.Details;
        return
        [
            ("$user", connections.UserId), ("$id", posting.Id), ("$title", details.Title),
            ("$company", details.Company), ("$source", details.Source.ToString()),
            ("$workMode", details.WorkMode.ToString()), ("$url", details.Url), ("$summary", details.Notes),
            ("$seenOn", SqliteJobRows.ToText(posting.SeenOn)), ("$createdAt", SqliteJobRows.ToText(posting.CreatedAt)),
            ("$updatedAt", SqliteJobRows.ToText(posting.UpdatedAt)),
        ];
    }

    private static (string Name, object? Value)[] ProfileParameters(PostingProfile profile)
    {
        var salary = profile.Salary;
        return
        [
            ("$seniority", profile.Seniority.ToString()), ("$country", profile.Country),
            ("$language", profile.Language), ("$salaryMin", salary?.Min), ("$salaryMax", salary?.Max),
            ("$salaryCurrency", salary?.Currency), ("$salaryPeriod", salary?.Period.ToString()),
        ];
    }

    private async Task InsertRequirementsAsync(
        SqliteConnection connection, JobPosting posting, CancellationToken cancellationToken)
    {
        var requirements = posting.Details.Requirements;
        for (var position = 0; position < requirements.Count; position++)
        {
            await SqliteCommands.ExecuteAsync(
                connection,
                "INSERT INTO job_posting_requirements (user_id, posting_id, position, name, level) VALUES ($user, $id, $position, $name, $level)",
                cancellationToken,
                ("$user", connections.UserId), ("$id", posting.Id), ("$position", position),
                ("$name", requirements[position].Name), ("$level", requirements[position].Level.ToString()));
        }
    }
}
