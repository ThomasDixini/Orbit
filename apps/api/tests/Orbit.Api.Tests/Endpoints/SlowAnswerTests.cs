using System.Net.ServerSentEvents;
using Orbit.Api.Application.Posts;
using Orbit.Api.Endpoints;
using Shouldly;

namespace Orbit.Api.Tests.Endpoints;

public sealed class SlowAnswerTests
{
    private static readonly TimeSpan Beat = TimeSpan.FromMilliseconds(20);

    private static async Task<List<SseItem<object>>> EventsAsync(
        Func<CancellationToken, Task<string>> work, CancellationToken cancellationToken = default)
    {
        var events = new List<SseItem<object>>();
        await foreach (var item in SlowAnswer.EventsOf(work, Beat, cancellationToken)) events.Add(item);
        return events;
    }

    [Fact]
    public async Task EventsOf_KeepsTheCallerWaitingUntilTheAnswer()
    {
        var events = await EventsAsync(async token =>
        {
            await Task.Delay(Beat * 10, token);
            return "written";
        });

        events.Count.ShouldBeGreaterThan(2);
        events.SkipLast(1).ShouldAllBe(item => item.EventType == SlowAnswer.Waiting);
        (events[^1].EventType, events[^1].Data).ShouldBe((SlowAnswer.Done, "written"));
    }

    [Fact]
    public async Task EventsOf_EndsWithWhyThereIsNoAnswer()
    {
        var events = await EventsAsync(
            _ => throw new PostWriterException(PostWriterProblem.SignedOut, "Not logged in"));

        events[^1].EventType.ShouldBe(SlowAnswer.Failed);
        events[^1].Data.ShouldBe(new SlowAnswerFailure(PostWriterProblem.SignedOut, "Not logged in"));
    }

    [Fact]
    public async Task EventsOf_StopsTheWorkWhenTheCallerLeaves()
    {
        using var caller = new CancellationTokenSource(Beat * 3);
        var stopped = new TaskCompletionSource();

        await Should.ThrowAsync<OperationCanceledException>(EventsAsync(
            async token =>
            {
                // Not token.Register: the work can end, and drop what it registered, before its turn to be told.
                try
                {
                    await Task.Delay(Timeout.Infinite, token);
                    return "";
                }
                finally
                {
                    stopped.SetResult();
                }
            },
            caller.Token));

        // The two sides hear of it in no fixed order.
        await stopped.Task.WaitAsync(TimeSpan.FromSeconds(10));
    }
}
