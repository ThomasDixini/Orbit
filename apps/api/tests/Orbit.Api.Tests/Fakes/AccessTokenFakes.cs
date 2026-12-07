using Orbit.Api.Application.AccessTokens;
using Orbit.Api.Domain.AccessTokens;

namespace Orbit.Api.Tests.Fakes;

/// <summary>Personal access tokens of one user kept in a list, for use case tests.</summary>
internal sealed class InMemoryPersonalAccessTokenRepository(string ownerId = "test-user") : IPersonalAccessTokenRepository
{
    private readonly List<(PersonalAccessToken Token, string Hash)> _tokens = [];

    public IReadOnlyList<string> StoredHashes => _tokens.Select(stored => stored.Hash).ToList();

    public Task<IReadOnlyList<PersonalAccessToken>> ListAsync(CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<PersonalAccessToken>>(_tokens.Select(stored => stored.Token).ToList());

    public Task AddAsync(PersonalAccessToken token, string secretHash, CancellationToken cancellationToken)
    {
        _tokens.Add((token, secretHash));
        return Task.CompletedTask;
    }

    public Task<bool> RemoveAsync(string id, CancellationToken cancellationToken) =>
        Task.FromResult(_tokens.RemoveAll(stored => stored.Token.Id == id) > 0);

    public Task<string?> FindOwnerAsync(string secretHash, CancellationToken cancellationToken) =>
        Task.FromResult(_tokens.Exists(stored => stored.Hash == secretHash) ? ownerId : null);
}

/// <summary>Numbers its secrets and "hashes" them with a prefix, so specs can predict both.</summary>
internal sealed class FakeAccessTokenSecrets : IAccessTokenSecrets
{
    private int _minted;

    public MintedSecret Mint()
    {
        var secret = $"orbit_pat_secret-{++_minted}";
        return new MintedSecret(secret, HashOf(secret));
    }

    public string HashOf(string secret) => $"hash:{secret}";
}
