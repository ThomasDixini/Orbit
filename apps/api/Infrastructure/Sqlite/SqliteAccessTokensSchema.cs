namespace Orbit.Api.Infrastructure.Sqlite;

/// <summary>
/// The personal access token table. It is deliberately left out of <see cref="SqliteSchema.UserTables"/>:
/// token hashes are credentials, so they never travel in a backup file, and a restore keeps the tokens a
/// program is already using.
/// </summary>
internal static class SqliteAccessTokensSchema
{
    internal const string Tables = """
        CREATE TABLE IF NOT EXISTS personal_access_tokens (
            user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            name TEXT NOT NULL,
            token_hash TEXT NOT NULL UNIQUE,
            created_at TEXT NOT NULL,
            PRIMARY KEY (user_id, id)
        );
        """;
}
