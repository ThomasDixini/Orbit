using Orbit.Api.Domain.Finances;
using Orbit.Api.Infrastructure.Sqlite;
using Shouldly;

namespace Orbit.Api.Tests.Infrastructure;

public sealed class SqliteIncomeSplitMoveRepositoryTests : IAsyncLifetime, IDisposable
{
    private readonly TemporarySqliteDatabase _database = new();
    private readonly SqliteConnectionFactory _connections;
    private readonly SqliteIncomeSplitMoveRepository _moves;

    public SqliteIncomeSplitMoveRepositoryTests()
    {
        _connections = TestUsers.FactoryFor(_database);
        _moves = new SqliteIncomeSplitMoveRepository(_connections);
    }

    public async Task InitializeAsync()
    {
        await using var connection = await _connections.OpenAsync(CancellationToken.None);
        await SqliteSchema.EnsureCreatedAsync(connection, CancellationToken.None);
        await TestUsers.InsertAsync(connection, TestUsers.DefaultId);
        await TestUsers.InsertAsync(connection, TestUsers.OtherId);
    }

    public Task DisposeAsync() => Task.CompletedTask;

    public void Dispose() => _database.Dispose();

    private static IncomeSplitMove Move(string id, string month = "2026-11", long cents = 20000) =>
        IncomeSplitMove.Create(id, month, "fun", "invest", cents);

    private SqliteIncomeSplitMoveRepository OtherUsersMoves() =>
        new(TestUsers.FactoryFor(_database, TestUsers.OtherId));

    [Fact]
    public async Task List_AnswersTheMovesOfTheMonthInTheOrderTheyWereSaved()
    {
        await _moves.SaveAsync(Move("b"), CancellationToken.None);
        await _moves.SaveAsync(Move("a"), CancellationToken.None);
        await _moves.SaveAsync(Move("c", month: "2026-12"), CancellationToken.None);

        var november = await _moves.ListAsync("2026-11", CancellationToken.None);

        november.Select(move => move.Id).ShouldBe(["b", "a"]);
    }

    [Fact]
    public async Task Save_ReplacesTheMoveWithTheSameId()
    {
        await _moves.SaveAsync(Move("a", cents: 100), CancellationToken.None);
        await _moves.SaveAsync(Move("a", cents: 250), CancellationToken.None);

        var november = await _moves.ListAsync("2026-11", CancellationToken.None);

        november.Select(move => move.AmountCents).ShouldBe([250L]);
    }

    [Fact]
    public async Task Delete_RemovesTheMove()
    {
        await _moves.SaveAsync(Move("a"), CancellationToken.None);

        await _moves.DeleteAsync("a", CancellationToken.None);

        (await _moves.ListAsync("2026-11", CancellationToken.None)).ShouldBeEmpty();
    }

    [Fact]
    public async Task TwoUsers_KeepTheirOwnMovesWithTheSameId()
    {
        await _moves.SaveAsync(Move("a", cents: 100), CancellationToken.None);
        await OtherUsersMoves().SaveAsync(Move("a", cents: 900), CancellationToken.None);

        var mine = await _moves.ListAsync("2026-11", CancellationToken.None);
        var theirs = await OtherUsersMoves().ListAsync("2026-11", CancellationToken.None);

        (mine.Single().AmountCents, theirs.Single().AmountCents).ShouldBe((100L, 900L));
    }

    [Fact]
    public async Task Delete_NeverRemovesAnotherUsersMove()
    {
        await _moves.SaveAsync(Move("a"), CancellationToken.None);

        await OtherUsersMoves().DeleteAsync("a", CancellationToken.None);

        (await _moves.ListAsync("2026-11", CancellationToken.None)).Count.ShouldBe(1);
    }
}
