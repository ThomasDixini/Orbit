using Orbit.Api.Domain.AccessTokens;
using Orbit.Api.Infrastructure.Sqlite;
using Shouldly;

namespace Orbit.Api.Tests.Infrastructure;

/// <summary>Personal access tokens stored in SQLite, per user, found by secret hash.</summary>
public sealed class SqlitePersonalAccessTokenRepositoryTests : IAsyncLifetime, IDisposable
{
    private static readonly DateTimeOffset Now = new(2026, 12, 6, 12, 0, 0, TimeSpan.Zero);

    private readonly TemporarySqliteDatabase _database = new();
    private readonly SqliteConnectionFactory _connections;
    private readonly SqlitePersonalAccessTokenRepository _tokens;
    private readonly SqlitePersonalAccessTokenRepository _otherTokens;

    public SqlitePersonalAccessTokenRepositoryTests()
    {
        _connections = TestUsers.FactoryFor(_database);
        _tokens = new SqlitePersonalAccessTokenRepository(_connections);
        _otherTokens = new SqlitePersonalAccessTokenRepository(TestUsers.FactoryFor(_database, TestUsers.OtherId));
    }

    public Task InitializeAsync() =>
        TestUsers.CreateSchemaAsync(_connections, TestUsers.DefaultId, TestUsers.OtherId);

    public Task DisposeAsync() => Task.CompletedTask;

    public void Dispose() => _database.Dispose();

    private Task AddAsync(SqlitePersonalAccessTokenRepository repository, string id, string hash, int minutes = 0) =>
        repository.AddAsync(PersonalAccessToken.Create(id, $"bot {id}", Now.AddMinutes(minutes)), hash, CancellationToken.None);

    [Fact]
    public async Task List_ReadsBackTheTokensOldestFirst()
    {
        await AddAsync(_tokens, "t2", "hash-2", minutes: 5);
        await AddAsync(_tokens, "t1", "hash-1");

        var tokens = await _tokens.ListAsync(CancellationToken.None);

        tokens.Select(token => (token.Id, token.Name, token.CreatedAt))
            .ShouldBe([("t1", "bot t1", Now), ("t2", "bot t2", Now.AddMinutes(5))]);
    }

    [Fact]
    public async Task FindOwner_ReturnsTheUserWhoseTokenHasTheHash()
    {
        await AddAsync(_otherTokens, "t1", "hash-1");

        (await _tokens.FindOwnerAsync("hash-1", CancellationToken.None)).ShouldBe(TestUsers.OtherId);
    }

    [Fact]
    public async Task FindOwner_ReturnsNullForAnUnknownHash()
    {
        await AddAsync(_tokens, "t1", "hash-1");

        (await _tokens.FindOwnerAsync("hash-2", CancellationToken.None)).ShouldBeNull();
    }

    [Fact]
    public async Task Remove_DeletesTheTokenSoItsHashNoLongerResolves()
    {
        await AddAsync(_tokens, "t1", "hash-1");

        var removed = await _tokens.RemoveAsync("t1", CancellationToken.None);

        (removed, await _tokens.FindOwnerAsync("hash-1", CancellationToken.None)).ShouldBe((true, null));
    }

    [Fact]
    public async Task Remove_NeverDeletesAnotherUsersToken()
    {
        await AddAsync(_otherTokens, "t1", "hash-1");

        var removed = await _tokens.RemoveAsync("t1", CancellationToken.None);

        (removed, (await _otherTokens.ListAsync(CancellationToken.None)).Count).ShouldBe((false, 1));
    }

    [Fact]
    public async Task List_NeverShowsAnotherUsersTokens()
    {
        await AddAsync(_otherTokens, "t1", "hash-1");

        (await _tokens.ListAsync(CancellationToken.None)).ShouldBeEmpty();
    }
}
