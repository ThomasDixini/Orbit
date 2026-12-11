using Orbit.Api.Application;
using Orbit.Api.Application.Finances;
using Orbit.Api.Application.Investments;
using Orbit.Api.Domain;
using Orbit.Api.Domain.Finances;
using Orbit.Api.Domain.Investments;
using Orbit.Api.Tests.Fakes;
using Shouldly;

namespace Orbit.Api.Tests.Application;

public class TransactionInvestmentUseCaseTests
{
    private static readonly DateOnly Day = new(2026, 10, 5);

    private readonly InMemoryFinanceCategoryRepository _categories = new(FinanceCategory.Create("food", "Food"));
    private readonly InMemoryAccountRepository _accounts = new(Account.CreateBankAccount("checking", "Checking"));
    private readonly InMemoryMoneyTransactionRepository _transactions = new();
    private readonly InMemoryInvestmentRepository _investments = new();
    private readonly ImmediateUnitOfWork _unitOfWork = new();

    public TransactionInvestmentUseCaseTests()
    {
        _investments.SaveAsync(TransactionLinkFixtures.Stock(), CancellationToken.None);
        _investments.SaveAsync(TransactionLinkFixtures.Stock("vale3"), CancellationToken.None);
        _investments.SaveAsync(TransactionLinkFixtures.SavingsBox(), CancellationToken.None);
    }

    private TransactionInvestmentMovements Movements => new(_investments);
    private SaveTransaction SaveTransaction =>
        new(_transactions, _categories, _accounts, new InMemorySinkingFundRepository(), Movements, _unitOfWork);
    private DeleteTransaction DeleteTransaction => new(_transactions, Movements, _unitOfWork);

    private static SaveTransactionCommand Move(
        long amountCents, InvestmentLinkCommand? investment, string id = "tx1") =>
        new(id, Day, "Broker", "food", "checking", amountCents, Investment: investment);

    private static InvestmentLinkCommand Units(string investmentId = "petr4", long quantity = 10_000_000_000, long price = 3845) =>
        new(investmentId, quantity, price);

    private Task SaveAsync(SaveTransactionCommand command) => SaveTransaction.ExecuteAsync(command, CancellationToken.None);

    private async Task<InvestmentTrade?> TradeAsync(string id = "tx-tx1") =>
        await _investments.FindTradeAsync(id, CancellationToken.None);

    private async Task<IReadOnlyList<BalanceEntry>> EntriesAsync() =>
        await _investments.ListBalanceEntriesAsync(CancellationToken.None);

    [Fact]
    public async Task Save_AnExpenseInAStockRecordsAPurchaseUnderTheTransactionId()
    {
        await SaveAsync(Move(-38450, Units()));

        var trade = (await TradeAsync())!;
        (trade.InvestmentId, trade.Date, trade.Kind, trade.QuantityBillionths, trade.UnitPriceCents)
            .ShouldBe(("petr4", Day, TradeKind.Buy, 10_000_000_000L, 3845L));
    }

    [Fact]
    public async Task Save_IncomeFromAStockRecordsASale()
    {
        await SaveAsync(Move(-38450, Units(), id: "buy"));

        await SaveAsync(Move(19225, Units(quantity: 5_000_000_000)));

        (await TradeAsync())!.Kind.ShouldBe(TradeKind.Sell);
    }

    [Fact]
    public async Task Save_RefusesASaleOfMoreThanWasHeld()
    {
        var save = () => SaveAsync(Move(38450, Units()));

        await Should.ThrowAsync<ConflictException>(save);
        (await TradeAsync()).ShouldBeNull();
    }

    [Fact]
    public async Task Save_RefusesAStockMovementWithoutUnits()
    {
        var save = () => SaveAsync(Move(-38450, new InvestmentLinkCommand("petr4")));

        var exception = await Should.ThrowAsync<DomainRuleException>(save);
        exception.Message.ShouldContain("\"petr4\"");
    }

    [Fact]
    public async Task Save_RefusesAnUnknownInvestment()
    {
        var save = () => SaveAsync(Move(-38450, Units("ghost")));

        var exception = await Should.ThrowAsync<ResourceNotFoundException>(save);
        exception.Message.ShouldContain("\"ghost\"");
    }

    [Theory]
    [InlineData(-88400, BalanceEntryKind.Deposit)]
    [InlineData(88400, BalanceEntryKind.Withdrawal)]
    public async Task Save_InABalanceInvestmentRecordsTheAmountAsAnEntry(long amountCents, BalanceEntryKind kind)
    {
        await SaveAsync(Move(amountCents, new InvestmentLinkCommand("rdb")));

        var entry = (await EntriesAsync()).Single();
        (entry.Id, entry.InvestmentId, entry.Kind, entry.AmountCents).ShouldBe(("tx-tx1", "rdb", kind, 88400L));
    }

    [Fact]
    public async Task Save_AnEditRebuildsTheMovementFromTheTransaction()
    {
        await SaveAsync(Move(-38450, Units()));

        await SaveAsync(Move(-76900, Units(quantity: 20_000_000_000)) with { Date = Day.AddDays(1) });

        var trade = (await TradeAsync())!;
        (trade.QuantityBillionths, trade.Date).ShouldBe((20_000_000_000L, Day.AddDays(1)));
    }

    [Fact]
    public async Task Save_MovingToAnotherInvestmentMovesTheMovement()
    {
        await SaveAsync(Move(-38450, Units()));

        await SaveAsync(Move(-88400, new InvestmentLinkCommand("rdb")));

        (await TradeAsync()).ShouldBeNull();
        (await EntriesAsync()).Single().Id.ShouldBe("tx-tx1");
    }

    [Fact]
    public async Task Save_WithoutTheLinkRemovesTheMovement()
    {
        await SaveAsync(Move(-38450, Units()));

        await SaveAsync(Move(-38450, null));

        (await TradeAsync()).ShouldBeNull();
    }

    [Fact]
    public async Task Save_RefusesToDropAPurchaseALaterSaleDependsOn()
    {
        await SaveAsync(Move(-38450, Units(), id: "buy"));
        await SaveAsync(Move(38450, Units(), id: "sell"));

        var save = () => SaveAsync(Move(-38450, null, id: "buy"));

        await Should.ThrowAsync<ConflictException>(save);
    }

    [Fact]
    public async Task Delete_RemovesTheMovementWithTheTransaction()
    {
        await SaveAsync(Move(-88400, new InvestmentLinkCommand("rdb")));

        await DeleteTransaction.ExecuteAsync("tx1", CancellationToken.None);

        (await EntriesAsync()).ShouldBeEmpty();
    }

    [Fact]
    public async Task DirectChanges_ToAMovementFromATransactionAreRefused()
    {
        await SaveAsync(Move(-38450, Units()));

        await Should.ThrowAsync<ConflictException>(() => new DeleteTrade(_investments).ExecuteAsync("tx-tx1", CancellationToken.None));
        await Should.ThrowAsync<ConflictException>(() => new SaveTrade(_investments).ExecuteAsync(
            new SaveTradeCommand("tx-tx1", "petr4", Day, TradeKind.Buy, 1_000_000_000, 100), CancellationToken.None));
        await Should.ThrowAsync<ConflictException>(() => new DeleteBalanceEntry(_investments).ExecuteAsync("tx-tx1", CancellationToken.None));
        await Should.ThrowAsync<ConflictException>(() => new SaveBalanceEntry(_investments).ExecuteAsync(
            new SaveBalanceEntryCommand("tx-tx1", "rdb", Day, BalanceEntryKind.Deposit, 100), CancellationToken.None));
    }

    [Fact]
    public async Task ConvertToCardPayment_RefusesATransactionThatMovedAnInvestment()
    {
        await SaveAsync(Move(-38450, Units()));
        var convert = new ConvertTransactionToCardPayment(
            _transactions, _accounts, new InMemoryCardPaymentRepository(), _unitOfWork);

        var conversion = () => convert.ExecuteAsync(new ConvertTransactionToCardPaymentCommand("tx1", "checking"), CancellationToken.None);

        await Should.ThrowAsync<ConflictException>(conversion);
    }
}
