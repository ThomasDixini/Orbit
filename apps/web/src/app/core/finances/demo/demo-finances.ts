import { LOCALE_ID, Injectable, inject } from '@angular/core';
import { Clock } from '../../calendar/clock';
import { isoDate } from '../../calendar/date-label';
import { AccountStatement, CardPayment } from '../account-statement';
import { Bill, BillDraft, BillsAgenda, CardInvoiceDue } from '../bills';
import { Account, FinanceCategory } from '../finance-references';
import { IncomeSplit, IncomeSplitMove } from '../income-split';
import { BalanceEntry, Income, Investment, MonthPrice, Portfolio, Trade } from '../investments';
import { NetWorthPoint } from '../net-worth';
import { Transaction } from '../transaction';
import { movementIdOf, transactionMovement } from '../transaction-movements';
import { addDays, addMonths, dayOfMonth, monthEnd } from './demo-dates';
import { DemoData, buildDemoData, priceOnDay } from './demo-data';
import { portfolioAt, withBalanceEntries } from './demo-portfolio';
import { statementsAt } from './demo-statements';

/** How many days back a settled bill still shows in the agenda. */
const SETTLED_DAYS = 30;
const NET_WORTH_MONTHS = 12;

/**
 * The made-up Finances data the demo screens work on, kept in memory for as long as the page is open: what
 * is added, changed or deleted in the demo stays until the page is reloaded, then starts again as it was.
 * Every figure the screens show (balances, invoices, the portfolio) is worked out from it, as the API does.
 */
@Injectable({ providedIn: 'root' })
export class DemoFinances {
  /** Today, `YYYY-MM-DD`. */
  readonly today = isoDate(inject(Clock).now());

  categories: FinanceCategory[];
  accounts: Account[];
  transactions: Transaction[];
  payments: CardPayment[];
  bills: Bill[];
  split: IncomeSplit;
  splitMoves: IncomeSplitMove[] = [];
  investments: Investment[];
  trades: Trade[];
  incomes: Income[];
  balanceEntries: BalanceEntry[] = [];
  monthPrices: MonthPrice[] = [];
  private readonly seed: DemoData;

  constructor() {
    const language = inject(LOCALE_ID) === 'pt-BR' ? 'pt-BR' : 'en-US';
    this.seed = buildDemoData(this.today, language);
    this.categories = [...this.seed.categories];
    this.accounts = [...this.seed.accounts];
    this.transactions = [...this.seed.transactions];
    this.payments = [...this.seed.payments];
    this.bills = [...this.seed.bills];
    this.split = this.seed.split;
    this.investments = [...this.seed.investments];
    this.trades = [...this.seed.trades];
    this.incomes = [...this.seed.incomes];
  }

  /** The transactions of a `YYYY-MM` month, newest day first. */
  transactionsIn(month: string): Transaction[] {
    return this.transactions
      .filter((transaction) => transaction.date.slice(0, 7) === month)
      .sort((first, second) => second.date.localeCompare(first.date));
  }

  paymentsIn(month: string): CardPayment[] {
    return this.payments
      .filter((payment) => payment.date.slice(0, 7) === month)
      .sort((first, second) => second.date.localeCompare(first.date));
  }

  statements(asOf: string): AccountStatement[] {
    return statementsAt(this.accounts, this.transactions, this.payments, asOf);
  }

  portfolio(asOf: string): Portfolio {
    const portfolio = portfolioAt({
      investments: this.investments,
      trades: this.trades,
      incomes: this.incomes,
      priceOn: (investmentId, day) => this.priceOn(investmentId, day, asOf),
      asOf,
    });
    return {
      ...withBalanceEntries(portfolio, this.investments, this.balanceEntries, asOf),
      monthPrices: [...this.monthPrices].sort((first, second) =>
        first.month.localeCompare(second.month),
      ),
    };
  }

  /** A price typed for a finished month wins over the made-up one; the current month keeps the latest price. */
  private priceOn(investmentId: string, day: string, asOf: string): number | undefined {
    const month = day.slice(0, 7);
    const typed =
      month < asOf.slice(0, 7)
        ? this.monthPrices.find(
            (price) => price.investmentId === investmentId && price.month === month,
          )
        : undefined;
    return typed?.cents ?? priceOnDay(this.seed, investmentId, day);
  }

  /**
   * Stores a transaction and rebuilds the investment movement it records, as the API does.
   * @example demo.saveTransaction({ ...purchase, investment: { investmentId: 'petr4', quantityBillionths: 10_000_000_000, unitPriceCents: 3845 } })
   */
  saveTransaction(transaction: Transaction): void {
    this.dropMovementOf(transaction.id);
    this.transactions = [
      ...this.transactions.filter((item) => item.id !== transaction.id),
      transaction,
    ];
    const investment = this.investments.find(
      (item) => item.id === transaction.investment?.investmentId,
    );
    const movement = investment && transactionMovement(transaction, investment);
    if (movement?.kind === 'trade') this.trades = [...this.trades, movement.trade];
    if (movement?.kind === 'balance')
      this.balanceEntries = [...this.balanceEntries, movement.entry];
  }

  /**
   * Deletes a transaction with the investment movement it recorded.
   * @example demo.deleteTransaction('a1')
   */
  deleteTransaction(transactionId: string): void {
    this.dropMovementOf(transactionId);
    this.transactions = this.transactions.filter((item) => item.id !== transactionId);
  }

  /**
   * What the transactions linked to a fund set aside: money going out adds, money coming in takes back.
   * @example demo.setAsideFor('demo-sinking-vehicle-tax') // 40000
   */
  setAsideFor(fundId: string): number {
    return this.transactions
      .filter((transaction) => transaction.sinkingFundId === fundId)
      .reduce((total, transaction) => total - transaction.amountCents, 0);
  }

  private dropMovementOf(transactionId: string): void {
    const movementId = movementIdOf(transactionId);
    this.trades = this.trades.filter((trade) => trade.id !== movementId);
    this.balanceEntries = this.balanceEntries.filter((entry) => entry.id !== movementId);
  }

  /** The open bills, the ones settled in the last 30 days, and the card invoices left to pay. */
  agenda(asOf: string): BillsAgenda {
    const since = addDays(asOf, -SETTLED_DAYS);
    const bills = this.bills.filter(
      (bill) => bill.settlement === undefined || bill.settlement.date >= since,
    );
    return { bills, cardInvoices: this.invoicesToPay(asOf) };
  }

  /**
   * Creates a bill, with every occurrence when it repeats, or replaces the open one with the same id.
   * @example demo.saveBill('rent', { kind: 'payable', description: 'Rent', categoryId: 'housing', amountCents: 150000, dueDate: '2026-11-05', repeat: { kind: 'monthly', count: 12 } })
   */
  saveBill(billId: string, draft: BillDraft): Bill[] {
    const { repeat, ...fields } = draft;
    const count = repeat?.count ?? 1;
    const made = Array.from({ length: count }, (_, index): Bill => {
      const series =
        repeat === undefined
          ? undefined
          : { seriesId: billId, recurrence: repeat.kind, number: index + 1, count };
      const step = repeat?.kind === 'yearly' ? 12 : 1;
      const dueDate = dayOfMonth(
        addMonths(draft.dueDate, index * step),
        Number(draft.dueDate.slice(8, 10)),
      );
      return { ...fields, id: index === 0 ? billId : `${billId}-${index + 1}`, dueDate, series };
    });
    this.bills = [
      ...this.bills.filter((bill) => !made.some((item) => item.id === bill.id)),
      ...made,
    ];
    return made;
  }

  /** Marks the bill paid or received and records the transaction it comes to. */
  settleBill(billId: string, settlement: NonNullable<Bill['settlement']>): Bill | undefined {
    const bill = this.bills.find((candidate) => candidate.id === billId);
    if (bill === undefined) return undefined;
    const settled = { ...bill, settlement };
    this.bills = this.bills.map((candidate) => (candidate.id === billId ? settled : candidate));
    this.transactions = [
      ...this.transactions.filter((transaction) => transaction.id !== settleTransactionId(billId)),
      {
        id: settleTransactionId(billId),
        date: settlement.date,
        description: bill.description,
        categoryId: bill.categoryId,
        accountId: settlement.accountId,
        amountCents: bill.kind === 'payable' ? -bill.amountCents : bill.amountCents,
      },
    ];
    return settled;
  }

  /** Undoes a settlement and removes the transaction it recorded. */
  reopenBill(billId: string): Bill | undefined {
    const bill = this.bills.find((candidate) => candidate.id === billId);
    if (bill === undefined) return undefined;
    const reopened = { ...bill, settlement: undefined };
    this.bills = this.bills.map((candidate) => (candidate.id === billId ? reopened : candidate));
    this.transactions = this.transactions.filter(
      (transaction) => transaction.id !== settleTransactionId(billId),
    );
    return reopened;
  }

  /** The net worth at the end of each of the last twelve months, from balances, invoices and the portfolio. */
  netWorthHistory(): NetWorthPoint[] {
    const history = this.portfolio(this.today).history ?? [];
    return Array.from({ length: NET_WORTH_MONTHS }, (_, index) =>
      addMonths(this.today, index + 1 - NET_WORTH_MONTHS),
    ).map((month) => {
      const end = month === this.today.slice(0, 7) ? this.today : monthEnd(month);
      const worth = this.statements(end).reduce(
        (total, statement) => total + statement.balanceCents,
        0,
      );
      const invested = history.find((point) => point.month === month)?.valueCents ?? 0;
      return { month, cents: worth + invested };
    });
  }

  private invoicesToPay(asOf: string): CardInvoiceDue[] {
    return this.statements(asOf).flatMap((statement): CardInvoiceDue[] => {
      const card = statement.card;
      if (card === undefined) return [];
      const due: CardInvoiceDue[] = [];
      if (card.amountDueCents > 0) {
        due.push({
          cardId: statement.accountId,
          dueOn: card.closedInvoice.dueOn,
          amountCents: card.amountDueCents,
          isClosed: true,
        });
      }
      if (card.openInvoice.amountCents > 0) {
        due.push({
          cardId: statement.accountId,
          dueOn: card.openInvoice.dueOn,
          amountCents: card.openInvoice.amountCents,
          isClosed: false,
        });
      }
      return due;
    });
  }
}

function settleTransactionId(billId: string): string {
  return `demo-settle-${billId}`;
}
