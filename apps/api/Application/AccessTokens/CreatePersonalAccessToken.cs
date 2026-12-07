using Orbit.Api.Domain;
using Orbit.Api.Domain.AccessTokens;

namespace Orbit.Api.Application.AccessTokens;

/// <summary>A token as just created, with its secret: the only moment the secret is ever available.</summary>
public sealed record CreatedAccessToken(PersonalAccessToken Token, string Secret);

/// <summary>Creates a personal access token for the signed-in user.</summary>
public sealed class CreatePersonalAccessToken(
    IPersonalAccessTokenRepository tokens, IAccessTokenSecrets secrets, TimeProvider clock)
{
    // Few programs act for one person; a cap keeps a leaked sign-in from minting tokens without end.
    public const int MaxTokensPerUser = 10;

    /// <summary>
    /// Validates the name, stores the token under the hash of a new secret and returns the secret once.
    /// </summary>
    /// <example><code>var created = await createToken.ExecuteAsync("OpenBot", ct); // created.Secret starts with "orbit_pat_"</code></example>
    public async Task<CreatedAccessToken> ExecuteAsync(string name, CancellationToken cancellationToken)
    {
        var token = PersonalAccessToken.Create(Guid.NewGuid().ToString(), name, clock.GetUtcNow());
        await RequireRoomAsync(cancellationToken);
        var minted = secrets.Mint();
        await tokens.AddAsync(token, minted.Hash, cancellationToken);
        return new CreatedAccessToken(token, minted.Secret);
    }

    private async Task RequireRoomAsync(CancellationToken cancellationToken)
    {
        var stored = await tokens.ListAsync(cancellationToken);
        if (stored.Count < MaxTokensPerUser) return;
        throw new DomainRuleException(
            $"Expected at most {MaxTokensPerUser} access tokens, received a request for token {stored.Count + 1}; revoke one first");
    }
}
