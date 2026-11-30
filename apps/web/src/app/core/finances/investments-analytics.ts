import {
  Income,
  InvestmentKind,
  MonthlyPoint,
  Portfolio,
  PortfolioLine,
  Trade,
  tradeTotalCents,
} from './investments';

import { DayRange, Period } from './period';

/** What the page narrows the portfolio to; an empty list means everything. */
export interface InvestmentFilters {
  readonly kinds: readonly InvestmentKind[];
  readonly investmentIds: readonly string[];
  readonly period: Period;
}

/** The part of the filters that says which investments are looked at. */
export type InvestmentSelection = Pick<InvestmentFilters, 'kinds' | 'investmentIds'>;

/** One class of investment and its share of the portfolio. */
export interface DistributionSlice {
  readonly kind: InvestmentKind;
  readonly valueCents: number;
  readonly percent: number;
}

/**
 * What a line is worth: its value, or what it cost while no price is known.
 * @example lineValueCents({ ...line, valueCents: undefined, costCents: 5000 }) // 5000
 */
export function lineValueCents(line: Pick<PortfolioLine, 'valueCents' | 'costCents'>): number {
  return line.valueCents ?? line.costCents;
}

/**
 * The lines of any of the picked kinds and, when investments are picked, only those; all of them when
 * nothing is picked.
 * @example filterLines(lines, { kinds: ['stock', 'fund'], investmentIds: [] }).length
 */
export function filterLines(
  lines: readonly PortfolioLine[],
  selection: InvestmentSelection,
): PortfolioLine[] {
  const { kinds, investmentIds } = selection;
  return lines.filter(
    (line) =>
      (kinds.length === 0 || kinds.includes(line.investment.kind)) &&
      (investmentIds.length === 0 || investmentIds.includes(line.investment.id)),
  );
}

/**
 * Whether anything is picked, so the figures are not the whole portfolio's.
 * @example isNarrowed({ kinds: [], investmentIds: ['petr4'] }) // true
 */
export function isNarrowed(selection: InvestmentSelection): boolean {
  return selection.kinds.length > 0 || selection.investmentIds.length > 0;
}

/**
 * The list with the item taken out when it is there, or added at the end when it is not.
 * @example toggled(['stock'], 'fund') // ['stock', 'fund']
 */
export function toggled<TItem>(items: readonly TItem[], item: TItem): TItem[] {
  return items.includes(item) ? items.filter((other) => other !== item) : [...items, item];
}

/**
 * Proventos received in each month, for the given investments; with a `range`, only the ones received
 * on its days count.
 * @example incomeByMonth(incomes, new Set(['petr4']), ['2026-10', '2026-11']) // [1500, 0]
 */
export function incomeByMonth(
  incomes: readonly Income[],
  investmentIds: ReadonlySet<string>,
  months: readonly string[],
  range?: DayRange,
): number[] {
  const mine = incomes.filter(
    (income) =>
      investmentIds.has(income.investmentId) &&
      (range === undefined || (income.date >= range.from && income.date <= range.to)),
  );
  return months.map((month) =>
    mine
      .filter((income) => income.date.slice(0, 7) === month)
      .reduce((total, income) => total + income.amountCents, 0),
  );
}

/**
 * What had been put in (purchases minus sales, at what they came to) by the end of each month.
 * @example appliedByMonth(trades, new Set(['petr4']), ['2026-10', '2026-11']) // [100000, 100000]
 */
export function appliedByMonth(
  trades: readonly Trade[],
  investmentIds: ReadonlySet<string>,
  months: readonly string[],
): number[] {
  const mine = trades.filter((trade) => investmentIds.has(trade.investmentId));
  return months.map((month) =>
    mine
      .filter((trade) => trade.date.slice(0, 7) <= month)
      .reduce((total, trade) => total + signedTradeCents(trade), 0),
  );
}

/**
 * How the portfolio splits between kinds of investment, biggest first; empty when it is worth nothing.
 * @example distribution(lines)[0] // { kind: 'fixedIncome', valueCents: 3491300, percent: 47 }
 */
export function distribution(lines: readonly PortfolioLine[]): DistributionSlice[] {
  const total = lines.reduce((sum, line) => sum + lineValueCents(line), 0);
  if (total <= 0) return [];
  const byKind = new Map<InvestmentKind, number>();
  for (const line of lines) {
    const kind = line.investment.kind;
    byKind.set(kind, (byKind.get(kind) ?? 0) + lineValueCents(line));
  }
  return [...byKind]
    .map(([kind, valueCents]) => ({ kind, valueCents, percent: (valueCents / total) * 100 }))
    .sort((first, second) => second.valueCents - first.valueCents);
}

function signedTradeCents(trade: Trade): number {
  const total = tradeTotalCents(trade.quantityThousandths, trade.unitPriceCents);
  return trade.kind === 'buy' ? total : -total;
}

/** How the investments and the CDI on the same money did inside a period, in percent. */
export interface PeriodPerformance {
  readonly returnPercent: number;
  readonly cdiPercent: number;
  /** The first and last month measured, `YYYY-MM`. */
  readonly fromMonth: string;
  readonly toMonth: string;
}

/** The growth accumulated since the first known month of a period, up to one of its months. */
export interface AccumulatedGrowth {
  readonly returnPercent: number;
  readonly cdiPercent: number;
}

const PERCENT = 100;

/**
 * The growth up to each month of a period, from its first known month (0%), chaining what each month
 * gained over the money invested in it. Money put in or taken out therefore does not move the
 * percentages by itself (a time-weighted return, by month).
 * @example accumulatedGrowth([june, july])[1]?.returnPercent // what July alone gained
 */
export function accumulatedGrowth(
  months: readonly (MonthlyPoint | undefined)[],
): (AccumulatedGrowth | undefined)[] {
  let previous: MonthlyPoint | undefined;
  let own = 1;
  let cdi = 1;
  return months.map((point) => {
    if (point === undefined) return undefined;
    if (previous !== undefined) {
      const rates = monthRates(previous, point);
      own *= 1 + rates.own;
      cdi *= 1 + rates.cdi;
    }
    previous = point;
    return { returnPercent: (own - 1) * PERCENT, cdiPercent: (cdi - 1) * PERCENT };
  });
}

/**
 * The return and the CDI inside the period, measured from the end of its first known month. Undefined
 * when fewer than two months are known, since one point cannot show a change.
 * @example periodPerformance([may, june, july])?.fromMonth // june's month
 */
export function periodPerformance(
  months: readonly (MonthlyPoint | undefined)[],
): PeriodPerformance | undefined {
  const known = months.filter((point): point is MonthlyPoint => point !== undefined);
  const last = accumulatedGrowth(known).at(-1);
  if (known.length < 2 || last === undefined) return undefined;
  return { ...last, fromMonth: known[1].month, toMonth: known[known.length - 1].month };
}

// What one month gained, for the investments and for the same money kept in the CDI. Money put in during
// the month joins what it opened with; a month with nothing invested gains nothing in either.
function monthRates(previous: MonthlyPoint, point: MonthlyPoint): { own: number; cdi: number } {
  const contributed = point.appliedCents - previous.appliedCents;
  const bought = (point.boughtCents ?? 0) - (previous.boughtCents ?? 0);
  // Bought and sold within the same month starting from nothing leaves only the purchases to go by.
  const baseOf = (opening: number): number => {
    const base = opening + Math.max(contributed, 0);
    return base > 0 ? base : bought;
  };
  const ownBase = baseOf(previous.valueCents);
  if (ownBase <= 0) return { own: 0, cdi: 0 };
  const received = (point.receivedCents ?? 0) - (previous.receivedCents ?? 0);
  const gain = point.valueCents - previous.valueCents - contributed + received;
  const cdiBase = baseOf(cdiValueCents(previous));
  const cdiGain = (point.cdiGainCents ?? 0) - (previous.cdiGainCents ?? 0);
  return { own: gain / ownBase, cdi: cdiBase > 0 ? cdiGain / cdiBase : 0 };
}

// What the same money would be worth in the CDI at the end of the month.
function cdiValueCents(point: MonthlyPoint): number {
  return point.appliedCents - (point.receivedCents ?? 0) + (point.cdiGainCents ?? 0);
}

/**
 * The investments that were held and are not any more: they have trades or statement lines, and nothing
 * left (proventos alone do not count: the investment may only have had its purchases deleted). They leave the list of assets but stay in the histories and the charts.
 * @example closedInvestmentIds(portfolio).has('cdb') // true after the last unit was sold
 */
export function closedInvestmentIds(
  portfolio: Pick<Portfolio, 'lines' | 'trades' | 'balanceEntries'>,
): Set<string> {
  const withActivity = new Set([
    ...portfolio.trades.map((trade) => trade.investmentId),
    ...(portfolio.balanceEntries ?? []).map((entry) => entry.investmentId),
  ]);
  return new Set(
    portfolio.lines
      .filter((line) => line.quantityThousandths === 0 && withActivity.has(line.investment.id))
      .map((line) => line.investment.id),
  );
}

/**
 * The month-end figures of several investments added up, one entry per month; a month none of them has a
 * figure for is undefined. The percentages are worked out again from the added amounts, since percentages
 * of different investments cannot be summed.
 * @example combineHistories([rdb, tesouro], ['2026-10'])[0]?.valueCents
 */
export function combineHistories(
  histories: readonly (readonly MonthlyPoint[] | undefined)[],
  months: readonly string[],
): (MonthlyPoint | undefined)[] {
  return months.map((month) => {
    const points = histories
      .map((history) => history?.find((point) => point.month === month))
      .filter((point): point is MonthlyPoint => point !== undefined);
    return points.length === 0 ? undefined : addUp(month, points);
  });
}

function addUp(month: string, points: readonly MonthlyPoint[]): MonthlyPoint {
  const sum = (amountOf: (point: MonthlyPoint) => number): number =>
    points.reduce((total, point) => total + amountOf(point), 0);
  const value = sum((point) => point.valueCents);
  const applied = sum((point) => point.appliedCents);
  const received = sum((point) => point.receivedCents ?? 0);
  const cdiGain = sum((point) => point.cdiGainCents ?? 0);
  const bought = sum((point) => point.boughtCents ?? 0);
  // Once nothing is left applied (everything redeemed), the return rests on what was put in.
  const basis = applied > 0 ? applied : bought;
  return {
    month,
    valueCents: value,
    appliedCents: applied,
    returnPercent: percentOf(value + received - applied, basis),
    cdiPercent: percentOf(cdiGain, basis),
    receivedCents: received,
    cdiGainCents: cdiGain,
    boughtCents: bought,
  };
}

function percentOf(cents: number, appliedCents: number): number {
  if (appliedCents <= 0) return 0;
  return Math.round((cents * PERCENT * PERCENT) / appliedCents) / PERCENT;
}
