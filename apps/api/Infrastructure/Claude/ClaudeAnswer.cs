using System.Text.Json;
using Orbit.Api.Application.Posts;

namespace Orbit.Api.Infrastructure.Claude;

/// <summary>Reads what Claude Code prints with <c>--output-format json</c>.</summary>
public static class ClaudeAnswer
{
    private const int UnauthorizedStatus = 401;
    private const int MaxShownLength = 200;

    /// <summary>
    /// The JSON shaped by the schema; throws <see cref="PostWriterException"/> when the command failed, telling
    /// apart the case only the user can solve, which is signing in.
    /// </summary>
    /// <example><code>ClaudeAnswer.Read("{\"is_error\":false,\"structured_output\":{\"ideas\":[]}}");</code></example>
    public static JsonElement Read(string printed)
    {
        var answer = Parse(printed);
        if (!IsError(answer) && answer.TryGetProperty("structured_output", out var output)) return output;
        var reason = answer.TryGetProperty("result", out var result) ? result.ToString() : printed;
        throw new PostWriterException(ProblemOf(answer, reason), $"Expected an answer from Claude, received: {Shown(reason)}");
    }

    private static JsonElement Parse(string printed)
    {
        try
        {
            using var document = JsonDocument.Parse(printed);
            if (document.RootElement.ValueKind == JsonValueKind.Object) return document.RootElement.Clone();
        }
        catch (JsonException)
        {
            // Reported below, as any other text that is not the expected object.
        }
        throw new PostWriterException(PostWriterProblem.Failed, $"Expected Claude to print a JSON object, received: {Shown(printed)}");
    }

    private static bool IsError(JsonElement answer) =>
        answer.TryGetProperty("is_error", out var error) && error.ValueKind == JsonValueKind.True;

    private static PostWriterProblem ProblemOf(JsonElement answer, string reason)
    {
        var refused = answer.TryGetProperty("api_error_status", out var status)
            && status.ValueKind == JsonValueKind.Number && status.GetInt32() == UnauthorizedStatus;
        return refused || reason.Contains("/login", StringComparison.Ordinal)
            ? PostWriterProblem.SignedOut
            : PostWriterProblem.Failed;
    }

    private static string Shown(string text) => text.Length <= MaxShownLength ? text : text[..MaxShownLength] + "…";
}
