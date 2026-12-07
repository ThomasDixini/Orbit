namespace Orbit.Api.Domain.Finances;

/// <summary>
/// The investment a transaction put money into or took money out of. A transaction linked to an investment
/// records the movement there too: a purchase or sale of units for an investment followed by its trades
/// (so the units and the unit price are given), or a deposit or withdrawal of the transaction's amount for one
/// followed by its balance (so neither is given).
/// </summary>
public sealed record InvestmentLink
{
    public string InvestmentId { get; }

    /// <summary>Units bought or sold, in thousandths; absent for a balance-tracked investment.</summary>
    public long? QuantityThousandths { get; }

    /// <summary>Price of one unit, in cents; absent for a balance-tracked investment.</summary>
    public long? UnitPriceCents { get; }

    private InvestmentLink(string investmentId, long? quantityThousandths, long? unitPriceCents)
    {
        InvestmentId = investmentId;
        QuantityThousandths = quantityThousandths;
        UnitPriceCents = unitPriceCents;
    }

    /// <summary>
    /// Builds a valid link: a valid investment id, and the units and unit price both given (above zero) or
    /// both left out.
    /// </summary>
    /// <example><code>InvestmentLink.Create("petr4", 10_000, 3845).IsTrade; // true</code></example>
    public static InvestmentLink Create(string investmentId, long? quantityThousandths, long? unitPriceCents)
    {
        var id = EntityId.Require(investmentId, "transaction investment id");
        if (quantityThousandths is null && unitPriceCents is null) return new InvestmentLink(id, null, null);
        if (quantityThousandths > 0 && unitPriceCents > 0) return new InvestmentLink(id, quantityThousandths, unitPriceCents);
        throw new DomainRuleException(
            $"Expected the units and unit price of the movement in investment {ReceivedValue.Quote(id)} to be both above zero or both left out, received {Shown(quantityThousandths)} thousandths at {Shown(unitPriceCents)} cents");
    }

    /// <summary>Whether the movement is a purchase or sale of units, rather than a change of balance.</summary>
    public bool IsTrade => QuantityThousandths is not null;

    private static string Shown(long? value) => value?.ToString(System.Globalization.CultureInfo.InvariantCulture) ?? "none";
}
