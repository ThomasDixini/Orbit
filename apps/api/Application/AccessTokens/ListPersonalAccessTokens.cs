using Orbit.Api.Domain.AccessTokens;

namespace Orbit.Api.Application.AccessTokens;

/// <summary>Lists the signed-in user's personal access tokens, never their secrets.</summary>
public sealed class ListPersonalAccessTokens(IPersonalAccessTokenRepository tokens)
{
    /// <summary>Returns every token of the user, oldest first.</summary>
    /// <example><code>var all = await listTokens.ExecuteAsync(ct);</code></example>
    public Task<IReadOnlyList<PersonalAccessToken>> ExecuteAsync(CancellationToken cancellationToken)
    {
        return tokens.ListAsync(cancellationToken);
    }
}
