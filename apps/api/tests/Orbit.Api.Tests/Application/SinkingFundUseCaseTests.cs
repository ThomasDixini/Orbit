using Orbit.Api.Application;
using Orbit.Api.Application.Finances;
using Orbit.Api.Domain;
using Orbit.Api.Domain.Finances;
using Orbit.Api.Tests.Fakes;
using Shouldly;

namespace Orbit.Api.Tests.Application;

public class SinkingFundUseCaseTests
{
    private static readonly DateOnly Today = new(2026, 11, 11);

    private readonly InMemorySinkingFundRepository _funds = new();
    private readonly InMemoryBillRepository _bills = new();
    private readonly InMemoryFinanceCategoryRepository _categories = new(FinanceCategory.Create("home", "Home"));
    private readonly ImmediateUnitOfWork _unitOfWork = new();

    private SaveSinkingFund Save => new(_funds, _categories, _unitOfWork);
    private readonly InMemoryMoneyTransactionRepository _transactions = new();

    private RollSinkingFunds Roll => new(_funds, _bills, _unitOfWork);
    private ListSinkingFunds List => new(_funds, _transactions);

    private static SinkingFundScheduleCommand EveryMonths(DateOnly? nextDue = null, int? interval = 2) =>
        new(SinkingFundScheduleKind.EveryMonths, interval, nextDue ?? new DateOnly(2026, 12, 10), null, null);

    private static SinkingFundScheduleCommand Yearly(int month = 1, int day = 15) =>
        new(SinkingFundScheduleKind.FixedDate, null, null, month, day);

    private static SaveSinkingFundCommand Grooming(
        SinkingFundScheduleCommand schedule, string id = "f1", string categoryId = "home", DateOnly? today = null) =>
        new(id, "Grooming", categoryId, 10000, schedule, today ?? Today);

    private async Task<SinkingFund> StoredAsync(string id) =>
        (await _funds.FindAsync(id, CancellationToken.None))!;

    [Fact]
    public async Task Save_StoresAnEveryMonthsFund()
    {
        var fund = await Save.ExecuteAsync(Grooming(EveryMonths()), CancellationToken.None);

        fund.NextDueDate.ShouldBe(new DateOnly(2026, 12, 10));
        fund.Schedule.ShouldBe(SinkingFundSchedule.EveryMonths(2, 10));
        (await StoredAsync("f1")).ShouldBeSameAs(fund);
    }

    [Theory]
    [InlineData(2026, 11, 11, 2027, 1, 15)]
    [InlineData(2027, 1, 15, 2027, 1, 15)]
    [InlineData(2027, 1, 16, 2028, 1, 15)]
    public async Task Save_ComputesTheNextOccurrenceOfAFixedDate(
        int year, int month, int day, int dueYear, int dueMonth, int dueDay)
    {
        var fund = await Save.ExecuteAsync(
            Grooming(Yearly(), today: new DateOnly(year, month, day)), CancellationToken.None);

        fund.NextDueDate.ShouldBe(new DateOnly(dueYear, dueMonth, dueDay));
    }

    [Fact]
    public async Task Save_RejectsAnUnknownCategory()
    {
        var save = () => Save.ExecuteAsync(Grooming(EveryMonths(), categoryId: "ghost"), CancellationToken.None);

        await Should.ThrowAsync<ResourceNotFoundException>(save);
    }

    [Fact]
    public async Task Save_RejectsAnEveryMonthsFundWithoutAnInterval()
    {
        var save = () => Save.ExecuteAsync(Grooming(EveryMonths(interval: null)), CancellationToken.None);

        var error = await Should.ThrowAsync<DomainRuleException>(save);
        error.Message.ShouldContain("interval in months");
    }

    [Fact]
    public async Task Save_RejectsANextDueDateBeforeToday()
    {
        var save = () => Save.ExecuteAsync(
            Grooming(EveryMonths(new DateOnly(2026, 11, 10))), CancellationToken.None);

        var error = await Should.ThrowAsync<DomainRuleException>(save);
        error.Message.ShouldContain("2026-11-10");
        error.Message.ShouldContain("2026-11-11");
    }

    [Fact]
    public async Task Save_ReplacesAnExistingFund()
    {
        await Save.ExecuteAsync(Grooming(EveryMonths()), CancellationToken.None);

        await Save.ExecuteAsync(Grooming(Yearly()) with { Description = "Vet" }, CancellationToken.None);

        (await _funds.ListAsync(CancellationToken.None)).Single().Description.ShouldBe("Vet");
    }

    [Fact]
    public async Task Delete_RemovesTheFundAndIgnoresAnUnknownId()
    {
        await Save.ExecuteAsync(Grooming(EveryMonths()), CancellationToken.None);
        var delete = new DeleteSinkingFund(_funds, _transactions, _unitOfWork);

        await delete.ExecuteAsync("f1", CancellationToken.None);
        await delete.ExecuteAsync("f1", CancellationToken.None);

        (await _funds.ListAsync(CancellationToken.None)).ShouldBeEmpty();
    }

    [Fact]
    public async Task List_ReturnsSavedValuesAndTheMonthlyTotal()
    {
        await Save.ExecuteAsync(Grooming(EveryMonths()), CancellationToken.None);
        await Save.ExecuteAsync(Grooming(Yearly(), id: "f2") with { AmountCents = 120000 }, CancellationToken.None);

        var overview = await List.ExecuteAsync(Today, CancellationToken.None);

        overview.Funds.Select(summary => summary.Fund.Id).ShouldBe(["f1", "f2"]);
        overview.Funds[0].SavedCents.ShouldBe(5000);
        overview.Funds[0].CycleStart.ShouldBe(new DateOnly(2026, 10, 10));
        overview.Funds[1].SavedCents.ShouldBe(90000);
        overview.TotalMonthlyCents.ShouldBe(5000 + 10000);
    }

    [Fact]
    public async Task Roll_CreatesOneBillAndAdvancesTheFund()
    {
        await Save.ExecuteAsync(Grooming(EveryMonths()), CancellationToken.None);

        var created = await Roll.ExecuteAsync(new DateOnly(2026, 12, 10), CancellationToken.None);

        created.Single().Id.ShouldBe("sf-f1-20261210");
        (await _bills.FindAsync("sf-f1-20261210", CancellationToken.None)).ShouldNotBeNull();
        (await StoredAsync("f1")).NextDueDate.ShouldBe(new DateOnly(2027, 2, 10));
    }

    [Fact]
    public async Task Roll_DoesNothingWhenNoFundIsDue()
    {
        await Save.ExecuteAsync(Grooming(EveryMonths()), CancellationToken.None);

        var created = await Roll.ExecuteAsync(Today, CancellationToken.None);

        created.ShouldBeEmpty();
        (await StoredAsync("f1")).NextDueDate.ShouldBe(new DateOnly(2026, 12, 10));
    }

    [Fact]
    public async Task Roll_RunTwiceForTheSameDayCreatesNothingTheSecondTime()
    {
        await Save.ExecuteAsync(Grooming(EveryMonths()), CancellationToken.None);
        await Roll.ExecuteAsync(new DateOnly(2026, 12, 10), CancellationToken.None);

        var second = await Roll.ExecuteAsync(new DateOnly(2026, 12, 10), CancellationToken.None);

        second.ShouldBeEmpty();
    }

    [Fact]
    public async Task Roll_CreatesABillForEveryMissedCycle()
    {
        await Save.ExecuteAsync(Grooming(Monthly(new DateOnly(2026, 11, 11))), CancellationToken.None);

        var created = await Roll.ExecuteAsync(new DateOnly(2027, 1, 20), CancellationToken.None);

        created.Select(bill => bill.DueDate).ShouldBe(
            [new DateOnly(2026, 11, 11), new DateOnly(2026, 12, 11), new DateOnly(2027, 1, 11)]);
        (await StoredAsync("f1")).NextDueDate.ShouldBe(new DateOnly(2027, 2, 11));
    }

    [Fact]
    public async Task Roll_CapsTheCyclesCreatedPerRun()
    {
        await Save.ExecuteAsync(Grooming(Monthly(new DateOnly(2026, 11, 11))), CancellationToken.None);

        var created = await Roll.ExecuteAsync(new DateOnly(2028, 12, 11), CancellationToken.None);

        created.Count.ShouldBe(RollSinkingFunds.MaxCyclesPerFund);
        (await StoredAsync("f1")).NextDueDate.ShouldBe(new DateOnly(2027, 11, 11));
    }

    [Fact]
    public async Task Roll_DoesNotDuplicateABillThatAlreadyExists()
    {
        await Save.ExecuteAsync(Grooming(EveryMonths()), CancellationToken.None);
        await _bills.SaveAsync((await StoredAsync("f1")).CurrentBill(), CancellationToken.None);

        var created = await Roll.ExecuteAsync(new DateOnly(2026, 12, 10), CancellationToken.None);

        created.ShouldBeEmpty();
        (await StoredAsync("f1")).NextDueDate.ShouldBe(new DateOnly(2027, 2, 10));
    }

    [Fact]
    public async Task Roll_RecordsTheEndOfEachCycleAndKeepsAChoiceAlreadyMade()
    {
        await Save.ExecuteAsync(Grooming(EveryMonths()), CancellationToken.None);
        var due = new DateOnly(2026, 12, 10);
        await _funds.SaveClosureAsync(
            SinkingFundClosure.Of(await StoredAsync("f1")).Decided(SinkingFundClosureChoice.Reset), CancellationToken.None);

        await Roll.ExecuteAsync(due, CancellationToken.None);

        var closure = (await _funds.ListClosuresAsync(CancellationToken.None)).Single();
        (closure.DueDate, closure.AmountCents, closure.Choice).ShouldBe((due, 10000L, SinkingFundClosureChoice.Reset));
    }

    [Fact]
    public async Task List_AddsUpWhatTheTransactionsSetAsideForEachFund()
    {
        await Save.ExecuteAsync(Grooming(EveryMonths()), CancellationToken.None);
        await SetAsideAsync("d1", new DateOnly(2026, 11, 1), -4000);
        await SetAsideAsync("w1", new DateOnly(2026, 11, 5), 500);

        var fund = (await List.ExecuteAsync(Today, CancellationToken.None)).Funds.Single();

        (fund.Ledger.HeldCents, fund.Ledger.Pending).ShouldBe((3500L, null));
    }

    [Fact]
    public async Task List_AsksWhatToDoWithWhatWasLeftBeyondTheBill()
    {
        await Save.ExecuteAsync(Grooming(EveryMonths()), CancellationToken.None);
        await SetAsideAsync("d1", new DateOnly(2026, 12, 1), -15000);
        await Roll.ExecuteAsync(new DateOnly(2026, 12, 10), CancellationToken.None);

        var ledger = (await List.ExecuteAsync(new DateOnly(2026, 12, 10), CancellationToken.None)).Funds.Single().Ledger;

        (ledger.HeldCents, ledger.Pending!.Closure.DueDate, ledger.Pending.SurplusCents)
            .ShouldBe((5000L, new DateOnly(2026, 12, 10), 5000L));
    }

    [Fact]
    public async Task Decide_ResetLetsWhatWasLeftGo()
    {
        await Save.ExecuteAsync(Grooming(EveryMonths()), CancellationToken.None);
        await SetAsideAsync("d1", new DateOnly(2026, 12, 1), -15000);
        await Roll.ExecuteAsync(new DateOnly(2026, 12, 10), CancellationToken.None);

        await new DecideSinkingFundClosure(_funds).ExecuteAsync(
            new DecideSinkingFundClosureCommand("f1", new DateOnly(2026, 12, 10), SinkingFundClosureChoice.Reset),
            CancellationToken.None);

        var ledger = (await List.ExecuteAsync(new DateOnly(2026, 12, 10), CancellationToken.None)).Funds.Single().Ledger;
        (ledger.HeldCents, ledger.Pending).ShouldBe((0L, null));
    }

    [Fact]
    public async Task Decide_RejectsACycleEndThatDoesNotExist()
    {
        var decide = () => new DecideSinkingFundClosure(_funds).ExecuteAsync(
            new DecideSinkingFundClosureCommand("f1", new DateOnly(2026, 12, 10), SinkingFundClosureChoice.Reset),
            CancellationToken.None);

        var exception = await Should.ThrowAsync<ResourceNotFoundException>(decide);
        exception.Message.ShouldContain("2026-12-10");
    }

    [Fact]
    public async Task Delete_KeepsTheTransactionsButUnlinksThem()
    {
        await Save.ExecuteAsync(Grooming(EveryMonths()), CancellationToken.None);
        await SetAsideAsync("d1", new DateOnly(2026, 11, 1), -4000);

        await new DeleteSinkingFund(_funds, _transactions, _unitOfWork).ExecuteAsync("f1", CancellationToken.None);

        (await _transactions.FindAsync("d1", CancellationToken.None))!.SinkingFundId.ShouldBeNull();
    }

    private Task SetAsideAsync(string id, DateOnly date, long amountCents) =>
        _transactions.SaveAsync(
            MoneyTransaction.Create(id, date, "Reserve", "home", "checking", amountCents, sinkingFundId: "f1"),
            CancellationToken.None);

    private static SinkingFundScheduleCommand Monthly(DateOnly nextDue) => EveryMonths(nextDue, interval: 1);
}
