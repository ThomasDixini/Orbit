using Orbit.Api.Application.AccessTokens;
using Orbit.Api.Domain.AccessTokens;

namespace Orbit.Api.Endpoints;

/// <summary>Body of <c>POST /access-tokens</c>: a name that says which program will use the token.</summary>
public sealed record CreateAccessTokenRequest(string Name);

/// <summary>A personal access token as listed: never its secret.</summary>
public sealed record AccessTokenResponse(string Id, string Name, DateTimeOffset CreatedAt)
{
    public static AccessTokenResponse From(PersonalAccessToken token) => new(token.Id, token.Name, token.CreatedAt);
}

/// <summary>A token just created, with the secret to send as <c>Authorization: Bearer ...</c>; shown once.</summary>
public sealed record CreatedAccessTokenResponse(string Id, string Name, DateTimeOffset CreatedAt, string Token)
{
    public static CreatedAccessTokenResponse From(CreatedAccessToken created) =>
        new(created.Token.Id, created.Token.Name, created.Token.CreatedAt, created.Secret);
}

/// <summary>
/// HTTP routes to manage personal access tokens. They need a sign-in token: an access token cannot list,
/// create or revoke tokens, so a leaked one cannot keep itself alive.
/// </summary>
public static class AccessTokenEndpoints
{
    /// <summary>
    /// Maps <c>GET /access-tokens</c>, <c>POST /access-tokens</c> (201 with the secret) and
    /// <c>DELETE /access-tokens/{id}</c> (204, or 404 for a token the user does not have).
    /// </summary>
    /// <example><code>app.MapAccessTokenEndpoints();</code></example>
    public static IEndpointRouteBuilder MapAccessTokenEndpoints(this IEndpointRouteBuilder routes)
    {
        routes.MapGet("/access-tokens", ListAsync);
        routes.MapPost("/access-tokens", CreateAsync);
        routes.MapDelete("/access-tokens/{id}", RevokeAsync);
        return routes;
    }

    private static async Task<IResult> ListAsync(
        ListPersonalAccessTokens listTokens, CancellationToken cancellationToken)
    {
        var tokens = await listTokens.ExecuteAsync(cancellationToken);
        return Results.Ok(tokens.Select(AccessTokenResponse.From));
    }

    private static async Task<IResult> CreateAsync(
        CreateAccessTokenRequest request, CreatePersonalAccessToken createToken, CancellationToken cancellationToken)
    {
        var created = await createToken.ExecuteAsync(request.Name, cancellationToken);
        return Results.Created($"/access-tokens/{created.Token.Id}", CreatedAccessTokenResponse.From(created));
    }

    private static async Task<IResult> RevokeAsync(
        string id, RevokePersonalAccessToken revokeToken, CancellationToken cancellationToken)
    {
        await revokeToken.ExecuteAsync(id, cancellationToken);
        return Results.NoContent();
    }
}
