using System.ComponentModel;
using System.Diagnostics;
using System.Text;
using System.Text.Json;
using Orbit.Api.Application.Posts;

namespace Orbit.Api.Infrastructure.Claude;

/// <summary>A tool Claude may use to answer, and the rule that allows it, such as <c>WebFetch(domain:redis.io)</c>.</summary>
public sealed record ClaudeTool(string Name, string Rule);

/// <summary>One question: the instructions, the material they apply to, and the JSON schema of the answer.</summary>
public sealed record ClaudeQuestion(string Instructions, string Material, string AnswerSchema, ClaudeTool? Tool = null);

/// <summary>Asks Claude one question and gets JSON back.</summary>
public interface IClaude
{
    Task<JsonElement> AskAsync(ClaudeQuestion question, CancellationToken cancellationToken);
}

/// <summary>
/// The Claude Code installed on this computer, run once for each question with the account the user signed in to.
/// It starts without the user's settings, hooks and servers, and without any tool the question does not name: the
/// material may hold text written by strangers, which must not be able to do anything here.
/// </summary>
public sealed class ClaudeCommand(ClaudeOptions options) : IClaude
{
    private const string OwnVariablePrefix = "CLAUDE";
    private const string AccountFolderVariable = "CLAUDE_CONFIG_DIR";
    private static readonly UTF8Encoding Utf8 = new(encoderShouldEmitUTF8Identifier: false);

    /// <summary>Answers with JSON in the shape of the schema; throws <see cref="PostWriterException"/> otherwise.</summary>
    /// <example><code>var answer = await claude.AskAsync(new ClaudeQuestion("Sum them.", "[1,2]", schema), token);</code></example>
    public async Task<JsonElement> AskAsync(ClaudeQuestion question, CancellationToken cancellationToken)
    {
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        deadline.CancelAfter(options.Timeout);
        using var process = Start(question);
        try
        {
            return ClaudeAnswer.Read(await ExchangeAsync(process, question.Material, deadline.Token));
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            throw new PostWriterException(
                PostWriterProblem.TookTooLong, $"Expected an answer within {options.Timeout.TotalSeconds} seconds, received none");
        }
        finally
        {
            Stop(process);
        }
    }

    private Process Start(ClaudeQuestion question)
    {
        try
        {
            return Process.Start(StartInfoFor(question))!;
        }
        catch (Win32Exception error)
        {
            throw new PostWriterException(
                PostWriterProblem.NotInstalled, $"Expected to find Claude Code as \"{options.Command}\", received: {error.Message}", error);
        }
    }

    private ProcessStartInfo StartInfoFor(ClaudeQuestion question)
    {
        var start = new ProcessStartInfo(options.Command, ArgumentsFor(question))
        {
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            StandardInputEncoding = Utf8,
            StandardOutputEncoding = Utf8,
            CreateNoWindow = true,
            // The user's own folder: unlike the temporary one, nobody else can leave files in it on any system.
            WorkingDirectory = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),
        };
        ForgetOuterSession(start.Environment);
        return start;
    }

    /// <summary>
    /// Takes out what Claude Code leaves in the environment when Orbit itself was started from inside it: the new
    /// one would take itself for a part of that session. Where the user keeps the account stays.
    /// </summary>
    private static void ForgetOuterSession(IDictionary<string, string?> environment)
    {
        var left = environment.Keys.Where(name =>
            name.StartsWith(OwnVariablePrefix, StringComparison.Ordinal) && name != AccountFolderVariable);
        foreach (var name in left.ToArray()) environment.Remove(name);
    }

    private IEnumerable<string> ArgumentsFor(ClaudeQuestion question) =>
    [
        "--print", "--safe-mode", "--strict-mcp-config", "--no-session-persistence",
        "--model", options.Model, "--effort", "low",
        "--output-format", "json", "--json-schema", question.AnswerSchema,
        "--system-prompt", question.Instructions,
        "--tools", question.Tool?.Name ?? "",
        .. question.Tool is null ? Array.Empty<string>() : ["--allowedTools", question.Tool.Rule],
    ];

    private static async Task<string> ExchangeAsync(Process process, string material, CancellationToken cancellationToken)
    {
        var output = process.StandardOutput.ReadToEndAsync(cancellationToken);
        // Read as well, or a full pipe would leave the command waiting forever.
        var errors = process.StandardError.ReadToEndAsync(cancellationToken);
        await SendAsync(process.StandardInput, material, cancellationToken);
        await Task.WhenAll(output, errors);
        await process.WaitForExitAsync(cancellationToken);
        return await output;
    }

    private static async Task SendAsync(StreamWriter input, string material, CancellationToken cancellationToken)
    {
        try
        {
            await input.WriteAsync(material.AsMemory(), cancellationToken);
            input.Close();
        }
        catch (IOException)
        {
            // It ended without reading the material; what it wrote before that says why.
        }
    }

    private static void Stop(Process process)
    {
        if (!process.HasExited) process.Kill(entireProcessTree: true);
    }
}
