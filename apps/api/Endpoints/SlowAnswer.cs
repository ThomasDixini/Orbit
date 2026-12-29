using System.Net.ServerSentEvents;
using System.Runtime.CompilerServices;
using Orbit.Api.Application.Posts;

namespace Orbit.Api.Endpoints;

/// <summary>Why there is no answer: a name the caller can explain to the user, and the details.</summary>
public sealed record SlowAnswerFailure(PostWriterProblem Problem, string Detail);

/// <summary>
/// Sends an answer that takes longer than a browser extension may wait: Chrome ends a request of its background
/// after 30 silent seconds. The response starts at once, says <c>waiting</c> now and then, and ends with one
/// <c>done</c> or <c>failed</c> event.
/// </summary>
public static class SlowAnswer
{
    public const string Waiting = "waiting";
    public const string Done = "done";
    public const string Failed = "failed";
    private static readonly TimeSpan Beat = TimeSpan.FromSeconds(10);

    /// <summary>Runs the work while keeping the caller waiting; the work stops when the caller leaves.</summary>
    /// <example><code>return SlowAnswer.Of(token => writePostDrafts.ExecuteAsync(brief, token), cancellationToken);</code></example>
    public static IResult Of<T>(Func<CancellationToken, Task<T>> work, CancellationToken cancellationToken)
        where T : class => TypedResults.ServerSentEvents(EventsOf(work, Beat, cancellationToken));

    /// <summary>The events themselves: one <c>waiting</c> at each beat, then the end.</summary>
    /// <example><code>await foreach (var item in SlowAnswer.EventsOf(work, beat, token)) { }</code></example>
    public static async IAsyncEnumerable<SseItem<object>> EventsOf<T>(
        Func<CancellationToken, Task<T>> work, TimeSpan beat, [EnumeratorCancellation] CancellationToken cancellationToken)
        where T : class
    {
        var answer = EndOf(work, cancellationToken);
        do
        {
            cancellationToken.ThrowIfCancellationRequested();
            yield return new SseItem<object>(new { }, Waiting);
        }
        while (await Task.WhenAny(answer, Task.Delay(beat, cancellationToken)) != answer);
        yield return await answer;
    }

    private static async Task<SseItem<object>> EndOf<T>(
        Func<CancellationToken, Task<T>> work, CancellationToken cancellationToken)
        where T : class
    {
        try
        {
            return new SseItem<object>(await work(cancellationToken), Done);
        }
        catch (PostWriterException error)
        {
            return new SseItem<object>(new SlowAnswerFailure(error.Problem, error.Message), Failed);
        }
    }
}
