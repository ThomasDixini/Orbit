using Orbit.Api.Domain.Finances;
using Orbit.Api.Domain.Investments;

namespace Orbit.Api.Tests;

/// <summary>Test fixture: what a transaction can be linked to, a sinking fund or an investment.</summary>
internal static class TransactionLinkFixtures
{
    /// <summary>A yearly R$ 1,200.00 fund due on 15 January 2027 (a cycle from 15 January 2026).</summary>
    public static SinkingFund Fund(string id, long amountCents = 120000) =>
        SinkingFund.Create(id, "IPVA", "food", amountCents, SinkingFundSchedule.FixedDate(1, 15), new DateOnly(2027, 1, 15));

    /// <summary>A stock, followed by its purchases and sales.</summary>
    public static Investment Stock(string id = "petr4") => Investment.Create(id, "PETR4", InvestmentKind.Stock, null);

    /// <summary>A savings box, followed by its balance.</summary>
    public static Investment SavingsBox(string id = "rdb") =>
        Investment.Create(id, "RDB", InvestmentKind.FixedIncome, null, tracking: InvestmentTracking.Balance);
}
