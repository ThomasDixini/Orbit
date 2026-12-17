using Orbit.Api.Domain.Finances;
using Orbit.Api.Domain.Investments;

namespace Orbit.Api.Tests;

/// <summary>Test fixture: what a transaction can be linked to: an investment.</summary>
internal static class TransactionLinkFixtures
{
    /// <summary>A stock, followed by its purchases and sales.</summary>
    public static Investment Stock(string id = "petr4") => Investment.Create(id, "PETR4", InvestmentKind.Stock, null);

    /// <summary>A savings box, followed by its balance.</summary>
    public static Investment SavingsBox(string id = "rdb") =>
        Investment.Create(id, "RDB", InvestmentKind.FixedIncome, null, tracking: InvestmentTracking.Balance);
}
