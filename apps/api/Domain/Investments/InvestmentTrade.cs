using Orbit.Api.Domain.Finances;

namespace Orbit.Api.Domain.Investments;

public enum TradeKind
{
    Buy,
    Sell,
}

/// <summary>
/// Units of an investment bought or sold on a day at a price. Quantities are kept in billionths of a
/// unit, so fractions (a Tesouro bond, a fund share, a slice of a bitcoin) need no floating point.
/// </summary>
public sealed class InvestmentTrade
{
    public const long BillionthsPerUnit = 1_000_000_000;

    // Nine million units: the web client handles quantities as JavaScript numbers, exact only up to 2^53.
    public const long MaxQuantityBillionths = 9_000_000 * BillionthsPerUnit;

    public string Id { get; }
    public string InvestmentId { get; }
    public DateOnly Date { get; }
    public TradeKind Kind { get; }

    /// <summary>Units traded, in billionths; always above zero.</summary>
    public long QuantityBillionths { get; }

    /// <summary>Price of one unit, in cents; always above zero.</summary>
    public long UnitPriceCents { get; }

    private InvestmentTrade(
        string id, string investmentId, DateOnly date, TradeKind kind, long quantityBillionths, long unitPriceCents)
    {
        Id = id;
        InvestmentId = investmentId;
        Date = date;
        Kind = kind;
        QuantityBillionths = quantityBillionths;
        UnitPriceCents = unitPriceCents;
    }

    /// <summary>
    /// Builds a valid trade: ids, a known kind, and a quantity and price above zero within the limits.
    /// </summary>
    /// <example><code>InvestmentTrade.Create("t1", "petr4", day, TradeKind.Buy, 100 * BillionthsPerUnit, 3845).TotalCents; // 384500</code></example>
    public static InvestmentTrade Create(
        string id, string investmentId, DateOnly date, TradeKind kind, long quantityBillionths, long unitPriceCents)
    {
        return new InvestmentTrade(
            EntityId.Require(id, "trade id"),
            EntityId.Require(investmentId, "trade investment id"),
            date,
            RequireKind(kind),
            RequireQuantity(quantityBillionths),
            RequirePrice(unitPriceCents));
    }

    /// <summary>
    /// Rebuilds a stored trade as it was saved, without today's rules.
    /// </summary>
    /// <example><code>InvestmentTrade.Restore("t1", "petr4", day, TradeKind.Buy, 100 * BillionthsPerUnit, 3845);</code></example>
    internal static InvestmentTrade Restore(
        string id, string investmentId, DateOnly date, TradeKind kind, long quantityBillionths, long unitPriceCents) =>
        new(id, investmentId, date, kind, quantityBillionths, unitPriceCents);

    /// <summary>What the trade moved, in cents (units times price, rounded to the cent).</summary>
    public long TotalCents => ValueOf(QuantityBillionths, UnitPriceCents);

    /// <summary>
    /// The value in cents of a quantity (in billionths of a unit) at a unit price.
    /// </summary>
    /// <example><code>InvestmentTrade.ValueOf(2_500_000_000, 1000); // 2500</code></example>
    public static long ValueOf(long quantityBillionths, long unitPriceCents) =>
        (long)Math.Round(quantityBillionths * (decimal)unitPriceCents / BillionthsPerUnit, MidpointRounding.AwayFromZero);

    private static TradeKind RequireKind(TradeKind kind)
    {
        if (Enum.IsDefined(kind)) return kind;
        throw new DomainRuleException($"Expected the trade kind to be Buy or Sell, received {(int)kind}");
    }

    private static long RequireQuantity(long quantityBillionths)
    {
        if (quantityBillionths > 0 && quantityBillionths <= MaxQuantityBillionths) return quantityBillionths;
        throw new DomainRuleException(
            $"Expected the quantity to be from 1 to {MaxQuantityBillionths} billionths of a unit, received {quantityBillionths}");
    }

    private static long RequirePrice(long unitPriceCents)
    {
        if (unitPriceCents > 0 && unitPriceCents <= MoneyTransaction.MaxAbsoluteAmountCents) return unitPriceCents;
        throw new DomainRuleException(
            $"Expected the unit price to be a number of cents from 1 to {MoneyTransaction.MaxAbsoluteAmountCents}, received {unitPriceCents}");
    }
}
