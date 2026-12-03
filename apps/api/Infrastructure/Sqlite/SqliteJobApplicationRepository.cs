using Microsoft.Data.Sqlite;
using Orbit.Api.Application.Jobs;
using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Infrastructure.Sqlite;

/// <summary>
/// Jobs stored in <c>job_applications</c>, with their requirements in <c>job_requirements</c> and their
/// status history in <c>job_status_changes</c>, both ordered by <c>position</c>.
/// </summary>
public sealed class SqliteJobApplicationRepository(SqliteConnectionFactory connections) : IJobApplicationRepository
{
    public async Task<JobApplication?> FindAsync(string id, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        var found = await LoadAsync(lease.Connection, " AND id = $id", " AND job_id = $id", cancellationToken, ("$id", id));
        return found.SingleOrDefault();
    }

    public async Task<IReadOnlyList<JobApplication>> ListAsync(CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        return await LoadAsync(lease.Connection, "", "", cancellationToken);
    }

    public async Task SaveAsync(JobApplication job, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        await lease.RunInTransactionAsync(() => WriteAsync(lease.Connection, job, cancellationToken), cancellationToken);
    }

    public async Task DeleteAsync(string id, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        // Requirements and history go with it through ON DELETE CASCADE.
        await SqliteCommands.ExecuteAsync(
            lease.Connection, "DELETE FROM job_applications WHERE user_id = $user AND id = $id", cancellationToken,
            ("$user", connections.UserId), ("$id", id));
    }

    // Always three queries, whatever the number of jobs; children are grouped in memory.
    private async Task<IReadOnlyList<JobApplication>> LoadAsync(
        SqliteConnection connection, string jobFilter, string childFilter, CancellationToken cancellationToken,
        params (string Name, object? Value)[] filterParameters)
    {
        var parameters = filterParameters.Prepend(("$user", (object?)connections.UserId)).ToArray();
        var requirements = await SqliteCommands.QueryAsync(
            connection,
            $"SELECT {SqliteJobRows.RequirementColumns} FROM job_requirements WHERE user_id = $user{childFilter} ORDER BY job_id, position",
            SqliteJobRows.ToRequirementRow, cancellationToken, parameters);
        var changes = await SqliteCommands.QueryAsync(
            connection,
            $"SELECT {SqliteJobRows.StatusChangeColumns} FROM job_status_changes WHERE user_id = $user{childFilter} ORDER BY job_id, position",
            SqliteJobRows.ToStatusChangeRow, cancellationToken, parameters);
        var requirementsByJob = requirements.ToLookup(row => row.JobId, row => row.Requirement);
        var changesByJob = changes.ToLookup(row => row.JobId, row => row.Change);
        return await SqliteCommands.QueryAsync(
            connection,
            $"SELECT {SqliteJobRows.JobColumns} FROM job_applications WHERE user_id = $user{jobFilter} ORDER BY updated_at DESC, id",
            reader => SqliteJobRows.ToJob(reader, requirementsByJob, changesByJob), cancellationToken, parameters);
    }

    private async Task WriteAsync(SqliteConnection connection, JobApplication job, CancellationToken cancellationToken)
    {
        await UpsertJobAsync(connection, job, cancellationToken);
        await DeleteChildrenAsync(connection, "job_requirements", job.Id, cancellationToken);
        await DeleteChildrenAsync(connection, "job_status_changes", job.Id, cancellationToken);
        await InsertRequirementsAsync(connection, job, cancellationToken);
        await InsertStatusChangesAsync(connection, job, cancellationToken);
    }

    private Task UpsertJobAsync(SqliteConnection connection, JobApplication job, CancellationToken cancellationToken)
    {
        var details = job.Details;
        // created_at is left out of the update so an edit never moves the creation time.
        return SqliteCommands.ExecuteAsync(
            connection,
            """
            INSERT INTO job_applications (user_id, id, title, company, source, work_mode, url, notes, created_at, updated_at)
            VALUES ($user, $id, $title, $company, $source, $workMode, $url, $notes, $createdAt, $updatedAt)
            ON CONFLICT (user_id, id) DO UPDATE SET
                title = excluded.title, company = excluded.company, source = excluded.source,
                work_mode = excluded.work_mode, url = excluded.url, notes = excluded.notes,
                updated_at = excluded.updated_at
            """,
            cancellationToken,
            ("$user", connections.UserId), ("$id", job.Id), ("$title", details.Title), ("$company", details.Company),
            ("$source", details.Source.ToString()), ("$workMode", details.WorkMode.ToString()), ("$url", details.Url),
            ("$notes", details.Notes), ("$createdAt", SqliteJobRows.ToText(job.CreatedAt)),
            ("$updatedAt", SqliteJobRows.ToText(job.UpdatedAt)));
    }

    // The table name is one of this class's own constants, never user input.
    private Task DeleteChildrenAsync(
        SqliteConnection connection, string table, string jobId, CancellationToken cancellationToken) =>
        SqliteCommands.ExecuteAsync(
            connection, $"DELETE FROM {table} WHERE user_id = $user AND job_id = $id", cancellationToken,
            ("$user", connections.UserId), ("$id", jobId));

    private async Task InsertRequirementsAsync(
        SqliteConnection connection, JobApplication job, CancellationToken cancellationToken)
    {
        var requirements = job.Details.Requirements;
        for (var position = 0; position < requirements.Count; position++)
        {
            await SqliteCommands.ExecuteAsync(
                connection,
                "INSERT INTO job_requirements (user_id, job_id, position, name, level) VALUES ($user, $id, $position, $name, $level)",
                cancellationToken,
                ("$user", connections.UserId), ("$id", job.Id), ("$position", position),
                ("$name", requirements[position].Name), ("$level", requirements[position].Level.ToString()));
        }
    }

    private async Task InsertStatusChangesAsync(
        SqliteConnection connection, JobApplication job, CancellationToken cancellationToken)
    {
        for (var position = 0; position < job.StatusChanges.Count; position++)
        {
            await SqliteCommands.ExecuteAsync(
                connection,
                "INSERT INTO job_status_changes (user_id, job_id, position, status, on_date) VALUES ($user, $id, $position, $status, $on)",
                cancellationToken,
                ("$user", connections.UserId), ("$id", job.Id), ("$position", position),
                ("$status", job.StatusChanges[position].Status.ToString()),
                ("$on", SqliteJobRows.ToText(job.StatusChanges[position].On)));
        }
    }
}
