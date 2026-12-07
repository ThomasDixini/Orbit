using System.Security.Cryptography;
using System.Text;
using Orbit.Api.Application.AccessTokens;

namespace Orbit.Api.Infrastructure.Auth;

/// <summary>
/// Makes secrets of 32 random bytes behind the <c>orbit_pat_</c> prefix and stores them as SHA-256 hashes.
/// A fast hash is enough here, unlike for passwords: the secret is random, so there is nothing to guess.
/// </summary>
public sealed class Sha256AccessTokenSecrets : IAccessTokenSecrets
{
    /// <summary>Starts every secret, so a request can tell an access token from a sign-in JWT.</summary>
    public const string Prefix = "orbit_pat_";

    private const int SecretBytes = 32;

    public MintedSecret Mint()
    {
        var secret = Prefix + Base64Url(RandomNumberGenerator.GetBytes(SecretBytes));
        return new MintedSecret(secret, HashOf(secret));
    }

    public string HashOf(string secret) =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(secret)));

    private static string Base64Url(byte[] bytes) =>
        Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
}
