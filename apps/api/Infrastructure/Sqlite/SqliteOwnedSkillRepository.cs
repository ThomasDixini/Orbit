using Microsoft.Data.Sqlite;
using Orbit.Api.Application.Jobs;
using Orbit.Api.Domain.Jobs;

namespace Orbit.Api.Infrastructure.Sqlite;

/// <summary>Owned skills stored in the <c>owned_skills</c> table, keyed by the lower-case skill key.</summary>
public sealed class SqliteOwnedSkillRepository(SqliteConnectionFactory connections) : IOwnedSkillRepository
{
    public async Task<IReadOnlyList<OwnedSkill>> ListAsync(CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        // The key is the lower-cased name, so ordering by it is a case-insensitive order by name.
        return await SqliteCommands.QueryAsync(
            lease.Connection, "SELECT name FROM owned_skills WHERE user_id = $user ORDER BY skill_key", ToSkill,
            cancellationToken, ("$user", connections.UserId));
    }

    public async Task AddAsync(OwnedSkill skill, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        await SqliteCommands.ExecuteAsync(
            lease.Connection,
            """
            INSERT INTO owned_skills (user_id, skill_key, name) VALUES ($user, $key, $name)
            ON CONFLICT (user_id, skill_key) DO UPDATE SET name = excluded.name
            """,
            cancellationToken,
            ("$user", connections.UserId), ("$key", skill.Key), ("$name", skill.Name));
    }

    public async Task RemoveAsync(string key, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        await SqliteCommands.ExecuteAsync(
            lease.Connection, "DELETE FROM owned_skills WHERE user_id = $user AND skill_key = $key", cancellationToken,
            ("$user", connections.UserId), ("$key", key));
    }

    private static OwnedSkill ToSkill(SqliteDataReader reader) => OwnedSkill.Restore(reader.GetString(0));
}
