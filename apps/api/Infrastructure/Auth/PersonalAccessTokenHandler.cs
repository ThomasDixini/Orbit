using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;
using Orbit.Api.Application.AccessTokens;

namespace Orbit.Api.Infrastructure.Auth;

/// <summary>
/// Signs in a request that carries <c>Authorization: Bearer orbit_pat_...</c> as the token's owner. The
/// principal is marked as coming from an access token, so authorization can keep it to the routes open to
/// programs (see <see cref="AccessPolicies"/>).
/// </summary>
public sealed class PersonalAccessTokenHandler(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder,
    ResolvePersonalAccessToken resolveToken)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string SchemeName = "PersonalAccessToken";
    public const string TokenKindClaim = "token_kind";
    public const string PersonalTokenKind = "personal";

    private const string BearerPrefix = "Bearer ";

    /// <summary>Tells whether the request's bearer token is a personal access token rather than a JWT.</summary>
    /// <example><code>PersonalAccessTokenHandler.CarriesAccessToken(context); // true for "Bearer orbit_pat_..."</code></example>
    public static bool CarriesAccessToken(HttpContext context) =>
        context.Request.Headers.Authorization.ToString()
            .StartsWith(BearerPrefix + Sha256AccessTokenSecrets.Prefix, StringComparison.Ordinal);

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        if (!CarriesAccessToken(Context)) return AuthenticateResult.NoResult();
        var secret = Context.Request.Headers.Authorization.ToString()[BearerPrefix.Length..].Trim();
        var ownerId = await resolveToken.ExecuteAsync(secret, Context.RequestAborted);
        if (ownerId is null)
        {
            return AuthenticateResult.Fail(
                "Expected a personal access token that exists, received an unknown or revoked one");
        }
        return AuthenticateResult.Success(new AuthenticationTicket(PrincipalFor(ownerId), SchemeName));
    }

    private static ClaimsPrincipal PrincipalFor(string ownerId)
    {
        var identity = new ClaimsIdentity(
            [new Claim(JwtRegisteredClaimNames.Sub, ownerId), new Claim(TokenKindClaim, PersonalTokenKind)],
            SchemeName);
        return new ClaimsPrincipal(identity);
    }
}
