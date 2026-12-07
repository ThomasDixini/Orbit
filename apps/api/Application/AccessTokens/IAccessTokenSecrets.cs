namespace Orbit.Api.Application.AccessTokens;

/// <summary>A freshly made secret, to show once, and the hash of it, to store.</summary>
public sealed record MintedSecret(string Secret, string Hash);

/// <summary>Port that makes access token secrets and hashes them for storage and lookup.</summary>
public interface IAccessTokenSecrets
{
    /// <summary>A new random secret, shaped so a request can tell it from a sign-in token.</summary>
    MintedSecret Mint();

    /// <summary>The hash a secret is stored under; the same secret always gives the same hash.</summary>
    string HashOf(string secret);
}
