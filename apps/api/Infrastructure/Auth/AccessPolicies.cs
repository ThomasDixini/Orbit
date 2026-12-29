using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;

namespace Orbit.Api.Infrastructure.Auth;

/// <summary>
/// Who may call which routes. A sign-in token reaches every route; a personal access token only the routes
/// that opt in with <see cref="JobTracker"/> or <see cref="PostWriter"/>, so a leaked token cannot read finances,
/// restore a backup or mint more tokens.
/// </summary>
public static class AccessPolicies
{
    /// <summary>The job tracker routes, open to sign-in tokens and to personal access tokens.</summary>
    public const string JobTracker = "job-tracker";

    /// <summary>The routes that write posts, open to sign-in tokens and to personal access tokens.</summary>
    public const string PostWriter = "post-writer";

    /// <summary>The policy of every route that does not name one: a signed-in user, not an access token.</summary>
    /// <example><code>options.FallbackPolicy = AccessPolicies.SignedInUser();</code></example>
    public static AuthorizationPolicy SignedInUser() =>
        new AuthorizationPolicyBuilder()
            .RequireAuthenticatedUser()
            .RequireAssertion(context => !CameFromAccessToken(context.User))
            .Build();

    /// <summary>The policy of the routes open to access tokens: any authenticated caller.</summary>
    /// <example><code>options.AddPolicy(AccessPolicies.JobTracker, AccessPolicies.AnyAuthenticatedCaller());</code></example>
    public static AuthorizationPolicy AnyAuthenticatedCaller() =>
        new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build();

    private static bool CameFromAccessToken(ClaimsPrincipal user) =>
        user.HasClaim(PersonalAccessTokenHandler.TokenKindClaim, PersonalAccessTokenHandler.PersonalTokenKind);
}
