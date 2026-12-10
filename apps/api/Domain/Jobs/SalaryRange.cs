using System.Text.RegularExpressions;

namespace Orbit.Api.Domain.Jobs;

/// <summary>The pay a job posting states, in whole units of its currency for each period.</summary>
public sealed partial class SalaryRange
{
    public const int MaxAmount = 100_000_000;

    public int Min { get; }
    public int Max { get; }
    public string Currency { get; }
    public PayPeriod Period { get; }

    private SalaryRange(int min, int max, string currency, PayPeriod period)
    {
        Min = min;
        Max = max;
        Currency = currency;
        Period = period;
    }

    /// <summary>
    /// Builds a range of positive whole amounts with the minimum not above the maximum, an ISO 4217 currency
    /// code (kept in upper case) and a defined period. A posting with one figure has the same min and max.
    /// </summary>
    /// <example><code>SalaryRange.Create(12000, 15000, "brl", PayPeriod.Month).Currency; // "BRL"</code></example>
    public static SalaryRange Create(int min, int max, string currency, PayPeriod period)
    {
        RequireAmounts(min, max);
        return new SalaryRange(min, max, RequireCurrency(currency), RequirePeriod(period));
    }

    /// <summary>Rebuilds a stored range as it was saved, without today's rules.</summary>
    /// <example><code>SalaryRange.Restore(12000, 15000, "BRL", PayPeriod.Month);</code></example>
    internal static SalaryRange Restore(int min, int max, string currency, PayPeriod period) =>
        new(min, max, currency, period);

    private static void RequireAmounts(int min, int max)
    {
        if (min >= 1 && max <= MaxAmount && min <= max) return;
        throw new DomainRuleException(
            $"Expected a salary range of 1-{MaxAmount} with the minimum not above the maximum, received {min}-{max}");
    }

    private static string RequireCurrency(string currency)
    {
        var code = currency.Trim().ToUpperInvariant();
        if (CurrencyCode().IsMatch(code)) return code;
        throw new DomainRuleException(
            $"Expected a three-letter ISO 4217 currency code such as BRL or USD, received {ReceivedValue.Quote(currency)}");
    }

    private static PayPeriod RequirePeriod(PayPeriod period)
    {
        if (Enum.IsDefined(period)) return period;
        throw new DomainRuleException($"Expected a pay period of Hour, Month or Year, received {(int)period}");
    }

    [GeneratedRegex(@"^[A-Z]{3}\z")]
    private static partial Regex CurrencyCode();
}
