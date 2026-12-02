using System.Text.RegularExpressions;

namespace Orbit.Api.Domain.Finances;

/// <summary>
/// Money moved from one part of the income split to another for one month only: what the first part
/// planned goes down by the amount and what the second one planned goes up by it. The plan itself, and
/// every other month, stay as they are.
/// </summary>
public sealed partial class IncomeSplitMove
{
    public string Id { get; }

    /// <summary>The <c>yyyy-MM</c> month the move applies to.</summary>
    public string Month { get; }

    public string FromPartId { get; }
    public string ToPartId { get; }
    public long AmountCents { get; }

    private IncomeSplitMove(string id, string month, string fromPartId, string toPartId, long amountCents)
    {
        Id = id;
        Month = month;
        FromPartId = fromPartId;
        ToPartId = toPartId;
        AmountCents = amountCents;
    }

    /// <summary>
    /// Builds a valid move: a month like <c>2026-11</c>, two different parts and an amount above zero
    /// within the amount limit.
    /// </summary>
    /// <example><code>IncomeSplitMove.Create("m1", "2026-11", "fun", "invest", 20000).AmountCents; // 20000</code></example>
    public static IncomeSplitMove Create(string id, string month, string fromPartId, string toPartId, long amountCents)
    {
        var from = EntityId.Require(fromPartId, "income split move source part id");
        var to = EntityId.Require(toPartId, "income split move target part id");
        RequireDifferentParts(from, to);
        return new IncomeSplitMove(
            EntityId.Require(id, "income split move id"), RequireMonth(month), from, to, RequireAmount(amountCents));
    }

    /// <summary>
    /// Rebuilds a stored move as it was saved, without today's rules.
    /// </summary>
    /// <example><code>IncomeSplitMove.Restore("m1", "2026-11", "fun", "invest", 20000);</code></example>
    internal static IncomeSplitMove Restore(string id, string month, string fromPartId, string toPartId, long amountCents) =>
        new(id, month, fromPartId, toPartId, amountCents);

    [GeneratedRegex(@"^\d{4}-(0[1-9]|1[0-2])$")]
    private static partial Regex MonthPattern();

    private static string RequireMonth(string? month)
    {
        if (month is not null && MonthPattern().IsMatch(month)) return month;
        throw new DomainRuleException(
            $"Expected the income split move month to look like 2026-11, received {ReceivedValue.Quote(month ?? "null")}");
    }

    private static void RequireDifferentParts(string from, string to)
    {
        if (from != to) return;
        throw new DomainRuleException(
            $"Expected an income split move between two different parts, received {ReceivedValue.Quote(from)} for both");
    }

    private static long RequireAmount(long amountCents)
    {
        if (amountCents is >= 1 and <= MoneyTransaction.MaxAbsoluteAmountCents) return amountCents;
        throw new DomainRuleException(
            $"Expected the income split move amount to be from 1 to {MoneyTransaction.MaxAbsoluteAmountCents} cents, received {amountCents}");
    }
}
