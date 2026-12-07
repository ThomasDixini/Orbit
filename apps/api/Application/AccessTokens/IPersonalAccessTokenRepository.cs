using Orbit.Api.Domain.AccessTokens;

namespace Orbit.Api.Application.AccessTokens;

/// <summary>Storage port for personal access tokens; the secret is only ever stored as its hash.</summary>
public interface IPersonalAccessTokenRepository
{
    /// <summary>The signed-in user's tokens, oldest first.</summary>
    Task<IReadOnlyList<PersonalAccessToken>> ListAsync(CancellationToken cancellationToken);

    /// <summary>Stores a new token of the signed-in user with the hash of its secret.</summary>
    Task AddAsync(PersonalAccessToken token, string secretHash, CancellationToken cancellationToken);

    /// <summary>Deletes the signed-in user's token with this id; false when they have none.</summary>
    Task<bool> RemoveAsync(string id, CancellationToken cancellationToken);

    /// <summary>
    /// The id of the user whose token has this secret hash, or null when none has. The one query not
    /// scoped to a signed-in user: it is how a request carrying a token finds out who it acts for.
    /// </summary>
    Task<string?> FindOwnerAsync(string secretHash, CancellationToken cancellationToken);
}
