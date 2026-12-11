/** What sort of asset an investment is; only used to label it. */
export type InvestmentKind = 'stock' | 'realEstateFund' | 'fixedIncome' | 'fund' | 'other';
export type TradeKind = 'buy' | 'sell';
/** What sort of provento was received. */
export type IncomeKind = 'dividend' | 'interestOnEquity' | 'yield';

/** The latest price typed for one unit of an investment, and the day it is from. */
export interface PricePoint {
  readonly cents: number;
  /** Local calendar day, `YYYY-MM-DD`. */
  readonly on: string;
}

/** How risky the user considers an investment, by their own principles; nothing is calculated from it. */
export type InvestmentRisk = 'low' | 'moderate' | 'high';

/**
 * How an investment is followed: by purchases and sales of units at a price (stocks, funds), or by its
 * balance like a bank statement (deposits, withdrawals, yield and what is taken out of it).
 */
export type InvestmentTracking = 'trades' | 'balance';

/** What a line of the statement of a balance-tracked investment is. */
export type BalanceEntryKind =
  'opening' | 'deposit' | 'withdrawal' | 'yield' | 'incomeTax' | 'iof' | 'fee';

export interface Investment {
  readonly id: string;
  readonly name: string;
  readonly kind: InvestmentKind;
  /** Absent until a price is typed; the investment is then valued at what it cost. */
  readonly price?: PricePoint;
  /** Absent until the user rates it. */
  readonly risk?: InvestmentRisk;
  /** Absent (or `trades`) when followed by purchases and sales; `balance` when followed by its balance. */
  readonly tracking?: InvestmentTracking;
}

/** What the investment form fills in; the id is given by the store. */
export type InvestmentDraft = Omit<Investment, 'id'>;

/** One investment as held today. */
export interface PortfolioLine {
  readonly investment: Investment;
  /** Units held, in billionths of a unit. */
  readonly quantityBillionths: number;
  readonly costCents: number;
  /** Absent when units are held but no price is known. */
  readonly valueCents?: number;
  readonly gainCents?: number;
  /** Everything the investment paid out so far. */
  readonly incomeCents: number;
}

export interface PortfolioTotals {
  readonly costCents: number;
  readonly valueCents: number;
  /** How many held investments are valued at cost for lack of a price. */
  readonly unpricedCount: number;
  readonly incomeCents: number;
  readonly incomeLast12MonthsCents: number;
}

/** How the portfolio did against leaving the same money in the CDI. */
export interface Performance {
  readonly investedCents: number;
  readonly gainCents: number;
  readonly gainPercent: number;
  readonly cdiGainCents: number;
  readonly cdiPercent: number;
  /** The last day a CDI rate is known for; absent when none could be fetched. */
  readonly cdiThrough?: string;
}

export interface Trade {
  readonly id: string;
  readonly investmentId: string;
  readonly date: string;
  readonly kind: TradeKind;
  readonly quantityBillionths: number;
  readonly unitPriceCents: number;
}

export type TradeDraft = Omit<Trade, 'id'>;

export interface Income {
  readonly id: string;
  readonly investmentId: string;
  readonly date: string;
  readonly kind: IncomeKind;
  readonly amountCents: number;
}

export type IncomeDraft = Omit<Income, 'id'>;

/** One line of the statement of a balance-tracked investment; the amount is always above zero. */
export interface BalanceEntry {
  readonly id: string;
  readonly investmentId: string;
  readonly date: string;
  readonly kind: BalanceEntryKind;
  readonly amountCents: number;
}

export type BalanceEntryDraft = Omit<BalanceEntry, 'id'>;

/**
 * The price of one unit of an investment at the end of a month, typed by the user. It wins over the quote
 * fetched for that month, so a month the market source gets wrong (or an asset it does not cover) can still
 * be valued.
 */
export interface MonthPrice {
  readonly investmentId: string;
  /** `YYYY-MM`. */
  readonly month: string;
  readonly cents: number;
}

/** The whole portfolio at the end of one month; what the evolution and return charts plot. */
export interface MonthlyPoint {
  /** `YYYY-MM`. */
  readonly month: string;
  readonly valueCents: number;
  readonly appliedCents: number;
  /** Accumulated return of the portfolio up to the month, in percent. */
  readonly returnPercent: number;
  /** Accumulated CDI on the same money up to the month, in percent. */
  readonly cdiPercent: number;
  /** Proventos received up to the month; with the CDI gain, it lets the percentages be worked out again when points are added up. */
  readonly receivedCents?: number;
  readonly cdiGainCents?: number;
  /** Everything put in up to the month; the percentages rest on it once the money still applied is gone. */
  readonly boughtCents?: number;
}

/** What the page reads. */
export interface Portfolio {
  readonly lines: readonly PortfolioLine[];
  readonly totals: PortfolioTotals;
  readonly performance?: Performance;
  /** Month-end history sent by the API, valued at the real closing prices; empty before the first trade. */
  readonly history?: readonly MonthlyPoint[];
  /** The same month-end history of each investment on its own, by id, so a class or one investment can be charted. */
  /** What the CDI rose in each month, from the first one of the portfolio, in percent; absent when unknown. */
  readonly cdiMonthly?: readonly { readonly month: string; readonly percent: number }[];
  readonly investmentHistories?: Readonly<Record<string, readonly MonthlyPoint[]>>;
  readonly trades: readonly Trade[];
  readonly incomes: readonly Income[];
  /** The statement lines of the balance-tracked investments; absent when there are none. */
  readonly balanceEntries?: readonly BalanceEntry[];
  /** The month-end prices typed by the user, oldest month first; absent when there are none. */
  readonly monthPrices?: readonly MonthPrice[];
}

/** One line of the movements list: a purchase, a sale or a provento. */
export interface Movement {
  readonly key: string;
  readonly id: string;
  readonly investmentId: string;
  readonly type: 'trade' | 'income';
  readonly date: string;
  readonly investmentName: string;
  readonly label: string;
  /** Signed from the portfolio's side: purchases negative, sales and proventos positive. */
  readonly cents: number;
}

/** Quantities are kept in billionths of a unit, fine enough for a slice of a bitcoin (0.000031485). */
export const BILLIONTHS_PER_UNIT = 1_000_000_000;
const QUANTITY_DECIMALS = 9;
/** Typed quantities: whole units with up to 9 decimals after a comma or a dot. */
const QUANTITY_PATTERN = /^(\d{1,7})(?:[.,](\d{1,9}))?$/;
// Nine million units, the API's limit: billionths stay exact as JavaScript numbers below 2^53.
const MAX_QUANTITY_BILLIONTHS = 9_000_000 * BILLIONTHS_PER_UNIT;

export const INVESTMENT_KIND_OPTIONS: readonly { value: InvestmentKind; label: string }[] = [
  { value: 'stock', label: 'Stock' },
  { value: 'realEstateFund', label: 'Real estate fund' },
  { value: 'fixedIncome', label: 'Fixed income' },
  { value: 'fund', label: 'Fund' },
  { value: 'other', label: 'Other' },
];

export const INVESTMENT_RISK_OPTIONS: readonly { value: InvestmentRisk; label: string }[] = [
  { value: 'low', label: 'Low risk' },
  { value: 'moderate', label: 'Moderate risk' },
  { value: 'high', label: 'High risk' },
];

export const INCOME_KIND_OPTIONS: readonly { value: IncomeKind; label: string }[] = [
  { value: 'dividend', label: 'Dividend' },
  { value: 'interestOnEquity', label: 'Interest on equity' },
  { value: 'yield', label: 'Fund yield' },
];

export const BALANCE_ENTRY_KIND_OPTIONS: readonly { value: BalanceEntryKind; label: string }[] = [
  { value: 'deposit', label: 'Deposit' },
  { value: 'withdrawal', label: 'Withdrawal' },
  { value: 'yield', label: 'Yield' },
  { value: 'incomeTax', label: 'Income tax (IR)' },
  { value: 'iof', label: 'IOF' },
  { value: 'fee', label: 'Fee' },
  { value: 'opening', label: 'Opening balance' },
];

/**
 * The label of a balance entry kind.
 * @example balanceEntryKindLabel('incomeTax') // 'Income tax (IR)'
 */
export function balanceEntryKindLabel(kind: BalanceEntryKind): string {
  return BALANCE_ENTRY_KIND_OPTIONS.find((option) => option.value === kind)?.label ?? kind;
}

/**
 * Whether an investment is followed by its balance instead of by purchases and sales.
 * @example isBalanceTracked({ tracking: 'balance' }) // true
 */
export function isBalanceTracked(investment: Pick<Investment, 'tracking'>): boolean {
  return investment.tracking === 'balance';
}

/**
 * The label of an investment kind.
 * @example investmentKindLabel('realEstateFund') // 'Real estate fund'
 */
export function investmentKindLabel(kind: InvestmentKind): string {
  return INVESTMENT_KIND_OPTIONS.find((option) => option.value === kind)?.label ?? kind;
}

/**
 * The label of a risk rating.
 * @example investmentRiskLabel('moderate') // 'Moderate risk'
 */
export function investmentRiskLabel(risk: InvestmentRisk): string {
  return INVESTMENT_RISK_OPTIONS.find((option) => option.value === risk)?.label ?? risk;
}

/**
 * The label of a provento kind.
 * @example incomeKindLabel('interestOnEquity') // 'Interest on equity'
 */
export function incomeKindLabel(kind: IncomeKind): string {
  return INCOME_KIND_OPTIONS.find((option) => option.value === kind)?.label ?? kind;
}

/**
 * Reads a quantity typed by the user as billionths of a unit; undefined when it is not shaped like
 * `100` or `2,5`.
 * @example parseQuantityBillionths('2,5') // 2500000000
 */
export function parseQuantityBillionths(text: string): number | undefined {
  const match = QUANTITY_PATTERN.exec(text.trim());
  if (match === null) return undefined;
  const fraction = (match[2] ?? '').padEnd(QUANTITY_DECIMALS, '0');
  return Number(match[1]) * BILLIONTHS_PER_UNIT + Number(fraction);
}

/**
 * Whether a typed quantity can be saved: read, above zero and within the API's limit.
 * @example isValidQuantity(parseQuantityBillionths('0')) // false
 */
export function isValidQuantity(billionths: number | undefined): billionths is number {
  return billionths !== undefined && billionths > 0 && billionths <= MAX_QUANTITY_BILLIONTHS;
}

/**
 * A quantity written the way it is read back: no trailing zeros.
 * @example quantityText(2500000000) // '2.5'
 */
export function quantityText(billionths: number): string {
  const whole = Math.floor(billionths / BILLIONTHS_PER_UNIT);
  const fraction = String(billionths % BILLIONTHS_PER_UNIT)
    .padStart(QUANTITY_DECIMALS, '0')
    .replace(/0+$/, '');
  return fraction === '' ? String(whole) : `${whole}.${fraction}`;
}

/**
 * What a quantity at a unit price comes to, in cents.
 * @example tradeTotalCents(2500000000, 1001) // 2503
 */
export function tradeTotalCents(quantityBillionths: number, unitPriceCents: number): number {
  return Math.round((quantityBillionths * unitPriceCents) / BILLIONTHS_PER_UNIT);
}

/**
 * The average price of the units held, in cents; 0 when nothing is held.
 * @example averagePriceCents({ ...line, quantityBillionths: 100000000000, costCents: 100000 }) // 1000
 */
export function averagePriceCents(
  line: Pick<PortfolioLine, 'quantityBillionths' | 'costCents'>,
): number {
  if (line.quantityBillionths === 0) return 0;
  return Math.round((line.costCents * BILLIONTHS_PER_UNIT) / line.quantityBillionths);
}

/**
 * A percentage with its sign.
 * @example formatPercent(20, 'en-US') // '+20.00%'
 */
export function formatPercent(percent: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: 'exceptZero',
  }).format(percent / 100);
}

/**
 * Purchases, sales and proventos in one list, newest day first; within a day the order given is kept
 * (trades, then proventos).
 * @example movements(portfolio, new Map([['petr4', 'PETR4']]))[0].label // 'Buy 100'
 */
export function movements(
  portfolio: Pick<Portfolio, 'trades' | 'incomes'>,
  investmentNames: ReadonlyMap<string, string>,
): Movement[] {
  const name = (investmentId: string): string =>
    investmentNames.get(investmentId) ?? 'Unknown investment';
  const trades = portfolio.trades.map((trade): Movement => ({
    key: `trade:${trade.id}`,
    id: trade.id,
    investmentId: trade.investmentId,
    type: 'trade',
    date: trade.date,
    investmentName: name(trade.investmentId),
    label: `${trade.kind === 'buy' ? 'Buy' : 'Sell'} ${quantityText(trade.quantityBillionths)}`,
    cents: signedTradeCents(trade),
  }));
  const incomes = portfolio.incomes.map((income): Movement => ({
    key: `income:${income.id}`,
    id: income.id,
    investmentId: income.investmentId,
    type: 'income',
    date: income.date,
    investmentName: name(income.investmentId),
    label: incomeKindLabel(income.kind),
    cents: income.amountCents,
  }));
  return [...trades, ...incomes].sort((first, second) => second.date.localeCompare(first.date));
}

function signedTradeCents(trade: Trade): number {
  const total = tradeTotalCents(trade.quantityBillionths, trade.unitPriceCents);
  return trade.kind === 'buy' ? -total : total;
}
