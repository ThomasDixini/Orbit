using Orbit.Api.Domain.Jobs;
using Orbit.Api.Infrastructure.Sqlite;
using Shouldly;

namespace Orbit.Api.Tests.Infrastructure;

/// <summary>Owned skills stored in SQLite, per user.</summary>
public sealed class SqliteOwnedSkillRepositoryTests : IAsyncLifetime, IDisposable
{
    private readonly TemporarySqliteDatabase _database = new();
    private readonly SqliteConnectionFactory _connections;
    private readonly SqliteOwnedSkillRepository _skills;

    public SqliteOwnedSkillRepositoryTests()
    {
        _connections = TestUsers.FactoryFor(_database);
        _skills = new SqliteOwnedSkillRepository(_connections);
    }

    public Task InitializeAsync() =>
        TestUsers.CreateSchemaAsync(_connections, TestUsers.DefaultId, TestUsers.OtherId);

    public Task DisposeAsync() => Task.CompletedTask;

    public void Dispose() => _database.Dispose();

    private async Task<string[]> NamesAsync(SqliteOwnedSkillRepository? repository = null)
    {
        var skills = await (repository ?? _skills).ListAsync(CancellationToken.None);
        return skills.Select(skill => skill.Name).ToArray();
    }

    [Fact]
    public async Task List_ReadsBackTheNameAndKey()
    {
        await _skills.AddAsync(OwnedSkill.Create("  Domain   Driven Design "), CancellationToken.None);

        var skills = await _skills.ListAsync(CancellationToken.None);

        skills.Select(skill => (skill.Name, skill.Key)).ShouldBe([("Domain Driven Design", "domain driven design")]);
    }

    [Fact]
    public async Task List_OrdersByNameIgnoringCase()
    {
        await _skills.AddAsync(OwnedSkill.Create("sql"), CancellationToken.None);
        await _skills.AddAsync(OwnedSkill.Create("Docker"), CancellationToken.None);
        await _skills.AddAsync(OwnedSkill.Create("C#"), CancellationToken.None);
        await _skills.AddAsync(OwnedSkill.Create("azure"), CancellationToken.None);

        (await NamesAsync()).ShouldBe(["azure", "C#", "Docker", "sql"]);
    }

    [Fact]
    public async Task Add_TheSameKeyKeepsOneRowWithTheLatestSpelling()
    {
        await _skills.AddAsync(OwnedSkill.Create("c#"), CancellationToken.None);

        await _skills.AddAsync(OwnedSkill.Create("C#"), CancellationToken.None);

        (await NamesAsync()).ShouldBe(["C#"]);
    }

    [Fact]
    public async Task Remove_DeletesTheSkillByKeyAndIgnoresAnUnknownKey()
    {
        await _skills.AddAsync(OwnedSkill.Create("C#"), CancellationToken.None);
        await _skills.AddAsync(OwnedSkill.Create("SQL"), CancellationToken.None);

        await _skills.RemoveAsync("missing", CancellationToken.None);
        await _skills.RemoveAsync("c#", CancellationToken.None);

        (await NamesAsync()).ShouldBe(["SQL"]);
    }

    [Fact]
    public async Task TwoUsers_StoreTheSameSkillKeyWithoutSeeingEachOther()
    {
        var others = new SqliteOwnedSkillRepository(TestUsers.FactoryFor(_database, TestUsers.OtherId));
        await _skills.AddAsync(OwnedSkill.Create("c#"), CancellationToken.None);
        await others.AddAsync(OwnedSkill.Create("C#"), CancellationToken.None);

        var seen = $"{string.Join(",", await NamesAsync())}|{string.Join(",", await NamesAsync(others))}";

        seen.ShouldBe("c#|C#");
    }

    [Fact]
    public async Task Queries_NeverSeeAnotherUsersSkills()
    {
        var others = new SqliteOwnedSkillRepository(TestUsers.FactoryFor(_database, TestUsers.OtherId));
        await others.AddAsync(OwnedSkill.Create("C#"), CancellationToken.None);

        (await NamesAsync()).ShouldBeEmpty();
    }

    [Fact]
    public async Task Remove_NeverDeletesAnotherUsersSkill()
    {
        var others = new SqliteOwnedSkillRepository(TestUsers.FactoryFor(_database, TestUsers.OtherId));
        await others.AddAsync(OwnedSkill.Create("C#"), CancellationToken.None);

        await _skills.RemoveAsync("c#", CancellationToken.None);

        (await NamesAsync(others)).ShouldBe(["C#"]);
    }
}
