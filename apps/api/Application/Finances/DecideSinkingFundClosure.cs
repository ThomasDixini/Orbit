using System.Globalization;
using Orbit.Api.Domain;
using Orbit.Api.Domain.Finances;

namespace Orbit.Api.Application.Finances;

public sealed record DecideSinkingFundClosureCommand(string FundId, DateOnly DueDate, SinkingFundClosureChoice Choice);

/// <summary>
/// Records what to do with what a fund held beyond its bill when a cycle ended: let it go, or carry it into
/// the next cycle. Deciding twice keeps the last choice.
/// </summary>
public sealed class DecideSinkingFundClosure(ISinkingFundRepository funds)
{
    /// <summary>
    /// Finds the end of the fund's cycle due on the day and stores the choice.
    /// </summary>
    /// <example><code>await decide.ExecuteAsync(new DecideSinkingFundClosureCommand("f1", new DateOnly(2027, 1, 15), SinkingFundClosureChoice.Reset), ct);</code></example>
    public async Task<SinkingFundClosure> ExecuteAsync(
        DecideSinkingFundClosureCommand command, CancellationToken cancellationToken)
    {
        var fundId = EntityId.Require(command.FundId, "sinking fund id");
        var closure = await funds.FindClosureAsync(fundId, command.DueDate, cancellationToken)
            ?? throw ResourceNotFoundException.For("sinking fund cycle end", string.Create(CultureInfo.InvariantCulture, $"{fundId} {command.DueDate:yyyy-MM-dd}"));
        var decided = closure.Decided(command.Choice);
        await funds.SaveClosureAsync(decided, cancellationToken);
        return decided;
    }
}
