namespace Orbit.Api.Domain.Finances;

/// <summary>What happens to what was set aside beyond a fund's bill when its cycle ends.</summary>
public enum SinkingFundClosureChoice
{
    /// <summary>The fund starts the next cycle empty.</summary>
    Reset,

    /// <summary>What is left after paying the bill starts the next cycle.</summary>
    CarryOver,
}

/// <summary>
/// The end of one cycle of a sinking fund: on the due date the bill took its cost out of what was set aside.
/// While no choice is made, the surplus is carried over, and the person is asked whether to keep it.
/// </summary>
public sealed record SinkingFundClosure
{
    public string FundId { get; }
    public DateOnly DueDate { get; }

    /// <summary>What the bill of the cycle cost, in cents.</summary>
    public long AmountCents { get; }

    /// <summary>What the person chose for the surplus; absent until asked and answered.</summary>
    public SinkingFundClosureChoice? Choice { get; }

    private SinkingFundClosure(string fundId, DateOnly dueDate, long amountCents, SinkingFundClosureChoice? choice)
    {
        FundId = fundId;
        DueDate = dueDate;
        AmountCents = amountCents;
        Choice = choice;
    }

    /// <summary>
    /// The undecided end of the fund's current cycle, costing what the fund's bill costs.
    /// </summary>
    /// <example><code>SinkingFundClosure.Of(fund).DueDate == fund.NextDueDate; // true</code></example>
    public static SinkingFundClosure Of(SinkingFund fund) => new(fund.Id, fund.NextDueDate, fund.AmountCents, null);

    /// <summary>
    /// Rebuilds a stored closure as it was saved.
    /// </summary>
    /// <example><code>SinkingFundClosure.Restore("f1", due, 120000, SinkingFundClosureChoice.Reset);</code></example>
    internal static SinkingFundClosure Restore(
        string fundId, DateOnly dueDate, long amountCents, SinkingFundClosureChoice? choice) =>
        new(fundId, dueDate, amountCents, choice);

    /// <summary>
    /// The closure with the person's choice for its surplus.
    /// </summary>
    /// <example><code>closure.Decided(SinkingFundClosureChoice.Reset).Choice; // Reset</code></example>
    public SinkingFundClosure Decided(SinkingFundClosureChoice choice)
    {
        if (!Enum.IsDefined(choice))
        {
            throw new DomainRuleException($"Expected the closure choice to be Reset or CarryOver, received {(int)choice}");
        }
        return new SinkingFundClosure(FundId, DueDate, AmountCents, choice);
    }

    /// <summary>
    /// What the fund holds after the bill, from what it held on the due date.
    /// </summary>
    /// <example><code>closure.Apply(130000); // 10000 carried over for a 120000 bill, 0 once reset</code></example>
    public long Apply(long heldCents) =>
        Choice == SinkingFundClosureChoice.Reset ? 0 : Math.Max(0, heldCents - AmountCents);
}
