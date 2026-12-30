using System.Diagnostics;
using Microsoft.Extensions.Configuration;
using Orbit.Api.Application.Posts;
using Orbit.Api.Infrastructure.Claude;
using Shouldly;

namespace Orbit.Api.Tests.Infrastructure;

public sealed class ClaudeCommandTests
{
    private const string Answer = """{"is_error":false,"structured_output":{"text":"ação"}}""";
    private static readonly TimeSpan Patience = TimeSpan.FromSeconds(20);

    private static ClaudeCommand Command(string path, TimeSpan timeout) => new(new ClaudeOptions(path, "some-model", timeout));

    private static ClaudeQuestion Question(ClaudeTool? tool = null) => new("Be brief.", Answer, "{}", tool);

    [Fact]
    public async Task Ask_SendsTheMaterialAndReadsTheAnswer()
    {
        using var program = new FakeClaudeProgram();

        var answer = await Command(program.Path, Patience).AskAsync(Question(), default);

        answer.GetProperty("text").GetString().ShouldBe("ação");
        program.Call.ShouldContain("--model some-model");
        program.Call.ShouldContain("--safe-mode");
        program.Call.ShouldNotContain("--allowedTools");
    }

    [Fact]
    public async Task Ask_AllowsOnlyTheToolOfTheQuestion()
    {
        using var program = new FakeClaudeProgram();

        await Command(program.Path, Patience).AskAsync(Question(new ClaudeTool("WebFetch", "WebFetch(domain:redis.io)")), default);

        program.Call.ShouldContain("--tools WebFetch --allowedTools WebFetch(domain:redis.io)");
    }

    [Fact]
    public async Task Ask_DoesNotPassAnOuterSessionOn()
    {
        using var program = new FakeClaudeProgram();
        var before = Environment.GetEnvironmentVariable("CLAUDECODE");
        Environment.SetEnvironmentVariable("CLAUDECODE", "outer-session");
        try
        {
            await Command(program.Path, Patience).AskAsync(Question(), default);
        }
        finally
        {
            Environment.SetEnvironmentVariable("CLAUDECODE", before);
        }

        program.Call.ShouldNotContain("outer-session");
    }

    [Fact]
    public async Task Ask_RunsInTheUsersOwnFolder()
    {
        using var program = new FakeClaudeProgram();

        await Command(program.Path, Patience).AskAsync(Question(), default);

        program.Folder.ShouldBe(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile));
    }

    [Fact]
    public async Task Ask_GivesUpOnAProgramThatHangs()
    {
        using var program = new FakeClaudeProgram(hangs: true);
        var clock = Stopwatch.StartNew();

        var error = await Should.ThrowAsync<PostWriterException>(
            Command(program.Path, TimeSpan.FromSeconds(1)).AskAsync(Question(), default));

        error.Problem.ShouldBe(PostWriterProblem.TookTooLong);
        clock.Elapsed.ShouldBeLessThan(Patience);
    }

    [Fact]
    public async Task Ask_StopsWhenTheCallerLeaves()
    {
        using var program = new FakeClaudeProgram(hangs: true);
        using var caller = new CancellationTokenSource(TimeSpan.FromSeconds(1));

        await Should.ThrowAsync<OperationCanceledException>(Command(program.Path, Patience).AskAsync(Question(), caller.Token));
    }

    [Fact]
    public async Task Ask_SaysWhenClaudeIsNotInstalled()
    {
        var error = await Should.ThrowAsync<PostWriterException>(
            Command("no-such-claude", Patience).AskAsync(Question(), default));

        error.Problem.ShouldBe(PostWriterProblem.NotInstalled);
        error.Message.ShouldContain("no-such-claude");
    }

    [Fact]
    public void Options_ComeFromTheConfigurationOrTheirDefaults()
    {
        var configured = new ConfigurationBuilder().AddInMemoryCollection([
            new(ClaudeOptions.CommandKey, "C:/tools/claude.exe"), new(ClaudeOptions.ModelKey, "other"),
            new(ClaudeOptions.TimeoutSecondsKey, "5"),
        ]).Build();

        ClaudeOptions.FromConfiguration(configured)
            .ShouldBe(new ClaudeOptions("C:/tools/claude.exe", "other", TimeSpan.FromSeconds(5)));
        ClaudeOptions.FromConfiguration(new ConfigurationBuilder().Build()).Command.ShouldBe("claude");
    }
}
