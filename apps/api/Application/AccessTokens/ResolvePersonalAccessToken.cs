namespace Orbit.Api.Application.AccessTokens;

/// <summary>Finds out which user a request carrying a personal access token acts for.</summary>
public sealed class ResolvePersonalAccessToken(IPersonalAccessTokenRepository tokens, IAccessTokenSecrets secrets)
{
    /// <summary>The id of the token's owner; null when the secret matches no token (unknown or revoked).</summary>
    /// <example><code>var userId = await resolveToken.ExecuteAsync("orbit_pat_...", ct);</code></example>
    public Task<string?> ExecuteAsync(string secret, CancellationToken cancellationToken)
    {
        return tokens.FindOwnerAsync(secrets.HashOf(secret), cancellationToken);
    }
}
