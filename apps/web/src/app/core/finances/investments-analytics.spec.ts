import { Income, MonthlyPoint, PortfolioLine, Trade } from './investments';
import {
  appliedByMonth,
  combineHistories,
  accumulatedGrowth,
  distribution,
  filterLines,
  incomeByMonth,
  isNarrowed,
  toggled,
  lineValueCents,
  periodPerformance,
} from './investments-analytics';

function line(
  id: string,
  kind: PortfolioLine['investment']['kind'],
  cost: number,
  value?: number,
): PortfolioLine {
  return {
    investment: { id, name: id.toUpperCase(), kind },
    quantityBillionths: 1_000_000_000,
    costCents: cost,
    valueCents: value,
    incomeCents: 0,
  };
}

describe('investments analytics', () => {
  it('values a line at cost while it has no price', () => {
    expect(lineValueCents(line('a', 'stock', 500))).toBe(500);
  });

  it('filters lines by the kinds and the investments picked', () => {
    const lines = [line('a', 'stock', 1), line('b', 'fund', 1), line('c', 'stock', 1)];
    const ids = (kinds: PortfolioLine['investment']['kind'][], investmentIds: string[]) =>
      filterLines(lines, { kinds, investmentIds }).map((item) => item.investment.id);

    expect([
      ids([], []),
      ids(['stock'], []),
      ids(['stock', 'fund'], []),
      ids([], ['a', 'b']),
      ids(['stock'], ['b', 'c']),
    ]).toEqual([['a', 'b', 'c'], ['a', 'c'], ['a', 'b', 'c'], ['a', 'b'], ['c']]);
  });

  it('says whether anything is picked', () => {
    expect([
      isNarrowed({ kinds: [], investmentIds: [] }),
      isNarrowed({ kinds: ['fund'], investmentIds: [] }),
      isNarrowed({ kinds: [], investmentIds: ['a'] }),
    ]).toEqual([false, true, true]);
  });

  it('adds an item that is not in the list and takes out one that is', () => {
    expect([toggled(['a'], 'b'), toggled(['a', 'b'], 'a')]).toEqual([['a', 'b'], ['b']]);
  });

  it('adds up proventos of the chosen investments by month', () => {
    const incomes: Income[] = [
      { id: '1', investmentId: 'a', date: '2026-10-28', kind: 'dividend', amountCents: 1500 },
      { id: '2', investmentId: 'a', date: '2026-11-02', kind: 'yield', amountCents: 500 },
      { id: '3', investmentId: 'b', date: '2026-11-03', kind: 'yield', amountCents: 900 },
    ];

    expect(incomeByMonth(incomes, new Set(['a']), ['2026-09', '2026-10', '2026-11'])).toEqual([
      0, 1500, 500,
    ]);
  });

  it('accumulates what was put in, taking sales out', () => {
    const trades: Trade[] = [
      {
        id: '1',
        investmentId: 'a',
        date: '2026-09-05',
        kind: 'buy',
        quantityBillionths: 10_000_000_000,
        unitPriceCents: 1000,
      },
      {
        id: '2',
        investmentId: 'a',
        date: '2026-10-05',
        kind: 'sell',
        quantityBillionths: 5_000_000_000,
        unitPriceCents: 1000,
      },
    ];

    expect(appliedByMonth(trades, new Set(['a']), ['2026-08', '2026-09', '2026-10'])).toEqual([
      0, 10000, 5000,
    ]);
  });

  it('splits the value between kinds, biggest first', () => {
    const slices = distribution([
      line('a', 'stock', 100, 300),
      line('b', 'fund', 100),
      line('c', 'stock', 100, 100),
    ]);

    expect(slices).toEqual([
      { kind: 'stock', valueCents: 400, percent: 80 },
      { kind: 'fund', valueCents: 100, percent: 20 },
    ]);
  });

  it('has no slices for a portfolio worth nothing', () => {
    expect(distribution([])).toEqual([]);
  });
});

describe('income in a range', () => {
  it('counts only the proventos received on the days of a range', () => {
    const incomes: Income[] = [
      { id: '1', investmentId: 'a', date: '2026-10-05', kind: 'yield', amountCents: 100 },
      { id: '2', investmentId: 'a', date: '2026-10-20', kind: 'yield', amountCents: 200 },
    ];

    expect(
      incomeByMonth(incomes, new Set(['a']), ['2026-10'], { from: '2026-10-10', to: '2026-10-31' }),
    ).toEqual([200]);
  });
});

/** A month-end point built from amounts: what it is worth, what was applied and the CDI gain. */
function monthEnd(
  month: string,
  valueCents: number,
  appliedCents: number,
  extra: Partial<MonthlyPoint> = {},
): MonthlyPoint {
  return { month, valueCents, appliedCents, returnPercent: 0, cdiPercent: 0, ...extra };
}

describe('period performance', () => {
  it('chains what each month gained since the first one, not the total since purchase', () => {
    const result = periodPerformance([
      monthEnd('2026-08', 11_000, 10_000),
      monthEnd('2026-09', 12_100, 10_000),
      monthEnd('2026-10', 13_310, 10_000),
    ]);

    expect(result?.returnPercent).toBeCloseTo(21, 6);
    expect([result?.fromMonth, result?.toMonth]).toEqual(['2026-09', '2026-10']);
  });

  it('is not diluted by money put in during the period', () => {
    const result = periodPerformance([
      monthEnd('2026-08', 11_000, 10_000),
      monthEnd('2026-09', 12_100, 10_000),
      monthEnd('2026-10', 111_100, 100_000),
    ]);

    // 10% in September, then 9 000 gained over the 102 100 invested in October.
    expect(result?.returnPercent).toBeCloseTo((1.1 * (1 + 9_000 / 102_100) - 1) * 100, 6);
  });

  it('is not moved by a withdrawal', () => {
    const result = periodPerformance([
      monthEnd('2026-09', 10_000, 10_000),
      monthEnd('2026-10', 6_000, 5_000),
    ]);

    expect(result?.returnPercent).toBeCloseTo(10, 6);
  });

  it('counts the proventos paid out in the month', () => {
    const result = periodPerformance([
      monthEnd('2026-09', 10_000, 10_000),
      monthEnd('2026-10', 10_000, 10_000, { receivedCents: 200 }),
    ]);

    expect(result?.returnPercent).toBeCloseTo(2, 6);
  });

  it('measures the CDI over the same money, month by month', () => {
    const result = periodPerformance([
      monthEnd('2026-08', 10_000, 10_000),
      monthEnd('2026-09', 10_000, 10_000, { cdiGainCents: 100 }),
      monthEnd('2026-10', 100_000, 100_000, { cdiGainCents: 1_101 }),
    ]);

    // 1% in September; October gains 1 001 over the 10 100 held plus the 90 000 put in.
    expect(result?.cdiPercent).toBeCloseTo((1.01 * (1 + 1_001 / 100_100) - 1) * 100, 6);
  });

  it('gains nothing in the months after everything was redeemed', () => {
    const result = periodPerformance([
      monthEnd('2026-08', 15_000, 15_000),
      monthEnd('2026-09', 0, -900, { cdiGainCents: 150 }),
      monthEnd('2026-10', 0, -900, { cdiGainCents: 180 }),
    ]);

    expect(result?.returnPercent).toBeCloseTo(6, 6);
    expect(result?.cdiPercent).toBeCloseTo(1, 6);
  });

  it('rests on the purchases when all was bought and sold within a month', () => {
    const result = periodPerformance([
      monthEnd('2026-09', 0, 0),
      monthEnd('2026-10', 0, -1_000, { boughtCents: 10_000 }),
    ]);

    expect(result?.returnPercent).toBeCloseTo(10, 6);
  });

  it('is unknown with fewer than two months', () => {
    expect([periodPerformance([]), periodPerformance([monthEnd('2026-10', 5, 1)])]).toEqual([
      undefined,
      undefined,
    ]);
  });
});

describe('accumulated growth', () => {
  it('starts at 0% on the first known month and leaves the unknown ones empty', () => {
    const [first, second, third, fourth] = accumulatedGrowth([
      undefined,
      monthEnd('2026-08', 11_000, 10_000),
      undefined,
      monthEnd('2026-10', 12_100, 10_000),
    ]);

    expect([first, second?.returnPercent, third]).toEqual([undefined, 0, undefined]);
    expect(fourth?.returnPercent).toBeCloseTo(10, 6);
  });
});

describe('combineHistories', () => {
  const rdb: MonthlyPoint[] = [
    {
      month: '2026-09',
      valueCents: 1100,
      appliedCents: 1000,
      returnPercent: 10,
      cdiPercent: 1,
      receivedCents: 0,
      cdiGainCents: 10,
    },
  ];
  const tesouro: MonthlyPoint[] = [
    {
      month: '2026-08',
      valueCents: 500,
      appliedCents: 500,
      returnPercent: 0,
      cdiPercent: 0,
      receivedCents: 0,
      cdiGainCents: 0,
    },
    {
      month: '2026-09',
      valueCents: 900,
      appliedCents: 1000,
      returnPercent: -10,
      cdiPercent: 3,
      receivedCents: 0,
      cdiGainCents: 30,
    },
  ];

  it('adds the investments up and works the percentages out again from the sums', () => {
    const [august, september] = combineHistories([rdb, tesouro], ['2026-08', '2026-09']);

    expect([august?.valueCents, september?.valueCents, september?.appliedCents]).toEqual([
      500, 2000, 2000,
    ]);
    expect([september?.returnPercent, september?.cdiPercent]).toEqual([0, 2]);
  });

  it('rests the percentages on what was put in once everything was redeemed', () => {
    const redeemed: MonthlyPoint[] = [
      {
        month: '2026-07',
        valueCents: 0,
        appliedCents: -879,
        returnPercent: 5.86,
        cdiPercent: 14,
        receivedCents: 0,
        cdiGainCents: 2100,
        boughtCents: 15000,
      },
    ];

    const [july] = combineHistories([redeemed], ['2026-07']);

    expect([july?.returnPercent, july?.cdiPercent]).toEqual([5.86, 14]);
  });

  it('leaves a month with no figures undefined', () => {
    expect(combineHistories([rdb, undefined], ['2026-07'])).toEqual([undefined]);
  });
});
