namespace Orbit.Api.Domain.Finances;

/// <summary>
/// Money that came in (positive amount) or went out (negative amount) of an account on a day. Named
/// MoneyTransaction so it never reads as a database transaction next to the SQLite code. It may say where the
/// money went: an investment it bought or was taken from.
/// </summary>
public sealed class MoneyTransaction
{
    public const int MaxDescriptionLength = 80;

    /// <summary>R$ 10 million: far above any personal transaction, low enough that sums never overflow.</summary>
    public const long MaxAbsoluteAmountCents = 1_000_000_000;

    /// <summary>Starts the id of the investment movement a transaction records, followed by the transaction id.</summary>
    public const string InvestmentMovementIdPrefix = "tx-";

    /// <summary>The longest id a transaction linked to an investment may have, so its movement id still fits.</summary>
    public const int MaxLinkedIdLength = 61;

    public string Id { get; }
    public DateOnly Date { get; }
    public string Description { get; }
    public string CategoryId { get; }
    public string AccountId { get; }

    /// <summary>Signed amount in cents: positive is income, negative is an expense; never zero.</summary>
    public long AmountCents { get; }

    /// <summary>The investment the money bought into (going out) or came from (coming in), if any.</summary>
    public InvestmentLink? Investment { get; }

    private MoneyTransaction(
        string id, DateOnly date, string description, string categoryId, string accountId, long amountCents,
        InvestmentLink? investment)
    {
        Id = id;
        Date = date;
        Description = description;
        CategoryId = categoryId;
        AccountId = accountId;
        AmountCents = amountCents;
        Investment = investment;
    }

    /// <summary>
    /// Builds a valid transaction: trimmed description, valid ids, a non-zero amount within the limit, and, when linked
    /// to an investment, an id short enough for its movement.
    /// </summary>
    /// <example><code>MoneyTransaction.Create("tx1", new DateOnly(2026, 10, 31), "Groceries", "food", "credit-card", -28640).IsIncome; // false</code></example>
    public static MoneyTransaction Create(
        string id, DateOnly date, string description, string categoryId, string accountId, long amountCents,
        InvestmentLink? investment = null)
    {
        var transactionId = EntityId.Require(id, "transaction id");
        return new MoneyTransaction(
            transactionId,
            date,
            RequiredText.Require(description, MaxDescriptionLength, "transaction description"),
            EntityId.Require(categoryId, "transaction category id"),
            EntityId.Require(accountId, "transaction account id"),
            RequireAmount(amountCents),
            RequireLinkable(transactionId, investment));
    }

    /// <summary>
    /// Rebuilds a stored transaction as it was saved, without today's rules.
    /// </summary>
    /// <example><code>MoneyTransaction.Restore("tx1", new DateOnly(2026, 10, 5), "Salary", "salary", "checking-account", 950000);</code></example>
    internal static MoneyTransaction Restore(
        string id, DateOnly date, string description, string categoryId, string accountId, long amountCents,
        InvestmentLink? investment = null) =>
        new(id, date, description, categoryId, accountId, amountCents, investment);

    public bool IsIncome => AmountCents > 0;

    /// <summary>The id of the trade or balance entry this transaction records in its investment.</summary>
    public string InvestmentMovementId => InvestmentMovementIdPrefix + Id;

    private static InvestmentLink? RequireLinkable(string id, InvestmentLink? investment)
    {
        if (investment is null || id.Length <= MaxLinkedIdLength) return investment;
        throw new DomainRuleException(
            $"Expected a transaction linked to an investment to have an id of at most {MaxLinkedIdLength} characters, received {ReceivedValue.Quote(id)}");
    }

    private static long RequireAmount(long amountCents)
    {
        if (amountCents != 0 && Math.Abs(amountCents) <= MaxAbsoluteAmountCents) return amountCents;
        throw new DomainRuleException(
            $"Expected the transaction amount to be a non-zero number of cents from -{MaxAbsoluteAmountCents} to {MaxAbsoluteAmountCents}, received {amountCents}");
    }
}
