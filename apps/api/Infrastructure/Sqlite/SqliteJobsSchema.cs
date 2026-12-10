namespace Orbit.Api.Infrastructure.Sqlite;

/// <summary>
/// The job tracker tables, kept apart from <see cref="SqliteSchema"/> so that file stays small. They are all
/// <c>CREATE TABLE IF NOT EXISTS</c>, so an existing database gains them at startup without a migration step.
/// </summary>
internal static class SqliteJobsSchema
{
    internal const string Tables = $"""
        CREATE TABLE IF NOT EXISTS job_applications (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            title TEXT NOT NULL,
            company TEXT NOT NULL,
            source TEXT NOT NULL,
            work_mode TEXT NOT NULL,
            url TEXT,
            notes TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            PRIMARY KEY (user_id, id)
        );
        CREATE INDEX IF NOT EXISTS ix_job_applications_updated_at ON job_applications (user_id, updated_at);
        CREATE TABLE IF NOT EXISTS job_requirements (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            job_id TEXT NOT NULL,
            position INTEGER NOT NULL,
            name TEXT NOT NULL,
            level TEXT NOT NULL,
            PRIMARY KEY (user_id, job_id, position),
            FOREIGN KEY (user_id, job_id) REFERENCES job_applications (user_id, id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS job_status_changes (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            job_id TEXT NOT NULL,
            position INTEGER NOT NULL,
            status TEXT NOT NULL,
            on_date TEXT NOT NULL,
            PRIMARY KEY (user_id, job_id, position),
            FOREIGN KEY (user_id, job_id) REFERENCES job_applications (user_id, id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS owned_skills (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            skill_key TEXT NOT NULL,
            name TEXT NOT NULL,
            PRIMARY KEY (user_id, skill_key)
        );
        {PostingTables}
        """;

    /// <summary>
    /// The postings seen on the market. They are not linked to <c>job_applications</c> by a foreign key: a
    /// posting and the job made from it only share the id, and either can be deleted alone. The salary
    /// columns are all null when the posting states no pay.
    /// </summary>
    private const string PostingTables = """
        CREATE TABLE IF NOT EXISTS job_postings (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            title TEXT NOT NULL,
            company TEXT NOT NULL,
            source TEXT NOT NULL,
            work_mode TEXT NOT NULL,
            url TEXT,
            summary TEXT NOT NULL,
            seniority TEXT NOT NULL,
            country TEXT NOT NULL,
            language TEXT NOT NULL,
            salary_min INTEGER,
            salary_max INTEGER,
            salary_currency TEXT,
            salary_period TEXT,
            seen_on TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            PRIMARY KEY (user_id, id)
        );
        CREATE INDEX IF NOT EXISTS ix_job_postings_seen_on ON job_postings (user_id, seen_on);
        CREATE TABLE IF NOT EXISTS job_posting_requirements (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            posting_id TEXT NOT NULL,
            position INTEGER NOT NULL,
            name TEXT NOT NULL,
            level TEXT NOT NULL,
            PRIMARY KEY (user_id, posting_id, position),
            FOREIGN KEY (user_id, posting_id) REFERENCES job_postings (user_id, id) ON DELETE CASCADE
        );
        """;
}
