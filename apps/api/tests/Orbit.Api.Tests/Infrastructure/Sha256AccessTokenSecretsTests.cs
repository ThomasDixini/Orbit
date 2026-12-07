using Orbit.Api.Infrastructure.Auth;
using Shouldly;

namespace Orbit.Api.Tests.Infrastructure;

public class Sha256AccessTokenSecretsTests
{
    private readonly Sha256AccessTokenSecrets _secrets = new();

    [Fact]
    public void Mint_MakesAPrefixedUrlSafeSecretAndItsHash()
    {
        var minted = _secrets.Mint();

        minted.Secret.ShouldStartWith(Sha256AccessTokenSecrets.Prefix);
        minted.Secret.ShouldMatch("^orbit_pat_[A-Za-z0-9_-]{43}$");
        minted.Hash.ShouldBe(_secrets.HashOf(minted.Secret));
    }

    [Fact]
    public void Mint_NeverRepeatsASecret()
    {
        _secrets.Mint().Secret.ShouldNotBe(_secrets.Mint().Secret);
    }

    [Fact]
    public void HashOf_IsTheLowerCaseHexSha256OfTheSecret()
    {
        _secrets.HashOf("abc").ShouldBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    }
}
