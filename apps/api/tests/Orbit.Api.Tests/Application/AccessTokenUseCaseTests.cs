using Orbit.Api.Application;
using Orbit.Api.Application.AccessTokens;
using Orbit.Api.Domain;
using Orbit.Api.Tests.Fakes;
using Shouldly;

namespace Orbit.Api.Tests.Application;

public class AccessTokenUseCaseTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 6, 12, 0, 0, TimeSpan.Zero);

    private readonly InMemoryPersonalAccessTokenRepository _tokens = new("ana");
    private readonly FakeAccessTokenSecrets _secrets = new();

    private Task<CreatedAccessToken> CreateAsync(string name) =>
        new CreatePersonalAccessToken(_tokens, _secrets, new FixedTimeProvider(Now, TimeZoneInfo.Utc))
            .ExecuteAsync(name, CancellationToken.None);

    private async Task<string[]> ListNamesAsync()
    {
        var tokens = await new ListPersonalAccessTokens(_tokens).ExecuteAsync(CancellationToken.None);
        return tokens.Select(token => token.Name).ToArray();
    }

    private Task<string?> ResolveAsync(string secret) =>
        new ResolvePersonalAccessToken(_tokens, _secrets).ExecuteAsync(secret, CancellationToken.None);

    [Fact]
    public async Task Create_ReturnsTheSecretOnceAndStoresOnlyItsHash()
    {
        var created = await CreateAsync(" OpenBot ");

        (created.Token.Name, created.Token.CreatedAt, created.Secret).ShouldBe(("OpenBot", Now, "orbit_pat_secret-1"));
        _tokens.StoredHashes.ShouldBe(["hash:orbit_pat_secret-1"]);
    }

    [Fact]
    public async Task Create_RejectsABlankNameAndStoresNothing()
    {
        await Should.ThrowAsync<DomainRuleException>(() => CreateAsync("  "));

        (await ListNamesAsync()).ShouldBeEmpty();
    }

    [Fact]
    public async Task Create_RejectsATokenPastTheCap()
    {
        for (var index = 0; index < CreatePersonalAccessToken.MaxTokensPerUser; index++) await CreateAsync($"bot {index}");

        var error = await Should.ThrowAsync<DomainRuleException>(() => CreateAsync("one more"));

        error.Message.ShouldContain("revoke one first");
    }

    [Fact]
    public async Task List_ReturnsTheTokensInTheOrderTheyWereCreated()
    {
        await CreateAsync("OpenBot");
        await CreateAsync("Script");

        (await ListNamesAsync()).ShouldBe(["OpenBot", "Script"]);
    }

    [Fact]
    public async Task Resolve_FindsTheOwnerOfAKnownSecret()
    {
        var created = await CreateAsync("OpenBot");

        (await ResolveAsync(created.Secret)).ShouldBe("ana");
    }

    [Fact]
    public async Task Resolve_ReturnsNullForAnUnknownSecret()
    {
        await CreateAsync("OpenBot");

        (await ResolveAsync("orbit_pat_guess")).ShouldBeNull();
    }

    [Fact]
    public async Task Revoke_MakesTheSecretStopResolving()
    {
        var created = await CreateAsync("OpenBot");

        await new RevokePersonalAccessToken(_tokens).ExecuteAsync(created.Token.Id, CancellationToken.None);

        (await ResolveAsync(created.Secret)).ShouldBeNull();
    }

    [Fact]
    public async Task Revoke_AnUnknownTokenIsNotFound()
    {
        var revoke = new RevokePersonalAccessToken(_tokens);

        await Should.ThrowAsync<ResourceNotFoundException>(() => revoke.ExecuteAsync("missing", CancellationToken.None));
    }
}
