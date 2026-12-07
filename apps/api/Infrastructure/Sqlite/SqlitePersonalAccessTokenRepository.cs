using System.Globalization;
using Microsoft.Data.Sqlite;
using Orbit.Api.Application.AccessTokens;
using Orbit.Api.Domain.AccessTokens;

namespace Orbit.Api.Infrastructure.Sqlite;

/// <summary>Personal access tokens stored in the <c>personal_access_tokens</c> table, by secret hash.</summary>
public sealed class SqlitePersonalAccessTokenRepository(SqliteConnectionFactory connections)
    : IPersonalAccessTokenRepository
{
    public async Task<IReadOnlyList<PersonalAccessToken>> ListAsync(CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        return await SqliteCommands.QueryAsync(
            lease.Connection,
            "SELECT id, name, created_at FROM personal_access_tokens WHERE user_id = $user ORDER BY created_at, id",
            ToToken,
            cancellationToken,
            ("$user", connections.UserId));
    }

    public async Task AddAsync(PersonalAccessToken token, string secretHash, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        await SqliteCommands.ExecuteAsync(
            lease.Connection,
            """
            INSERT INTO personal_access_tokens (user_id, id, name, token_hash, created_at)
            VALUES ($user, $id, $name, $hash, $createdAt)
            """,
            cancellationToken,
            ("$user", connections.UserId), ("$id", token.Id), ("$name", token.Name), ("$hash", secretHash),
            ("$createdAt", token.CreatedAt.ToUniversalTime().ToString("o", CultureInfo.InvariantCulture)));
    }

    public async Task<bool> RemoveAsync(string id, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        var removed = await SqliteCommands.ExecuteAsync(
            lease.Connection,
            "DELETE FROM personal_access_tokens WHERE user_id = $user AND id = $id",
            cancellationToken,
            ("$user", connections.UserId), ("$id", id));
        return removed > 0;
    }

    public async Task<string?> FindOwnerAsync(string secretHash, CancellationToken cancellationToken)
    {
        await using var lease = await connections.LeaseAsync(cancellationToken);
        var owners = await SqliteCommands.QueryAsync(
            lease.Connection,
            "SELECT user_id FROM personal_access_tokens WHERE token_hash = $hash",
            reader => reader.GetString(0),
            cancellationToken,
            ("$hash", secretHash));
        return owners.FirstOrDefault();
    }

    private static PersonalAccessToken ToToken(SqliteDataReader reader) =>
        PersonalAccessToken.Restore(
            reader.GetString(0),
            reader.GetString(1),
            DateTimeOffset.Parse(reader.GetString(2), CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind));
}
