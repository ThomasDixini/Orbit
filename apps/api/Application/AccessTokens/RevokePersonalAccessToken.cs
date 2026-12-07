namespace Orbit.Api.Application.AccessTokens;

/// <summary>Revokes a personal access token: from then on every request carrying it is rejected.</summary>
public sealed class RevokePersonalAccessToken(IPersonalAccessTokenRepository tokens)
{
    /// <summary>Deletes the user's token with this id; throws when the user has no such token.</summary>
    /// <example><code>await revokeToken.ExecuteAsync("3f2b7c1e-0d4a-4c55-9a51-6b1f6c2d8e90", ct);</code></example>
    public async Task ExecuteAsync(string id, CancellationToken cancellationToken)
    {
        if (await tokens.RemoveAsync(id, cancellationToken)) return;
        throw ResourceNotFoundException.For("access token", id);
    }
}
