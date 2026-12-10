import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Clock } from '../calendar/clock';
import { FixedClock } from '../calendar/fixed-clock';
import { IdGenerator } from '../ids/id-generator';
import { SequentialIdGenerator } from '../ids/sequential-id-generator';
import { FakeInvestmentsGateway } from './fake-investments-gateway';
import { TradeDraft } from './investments';
import { InvestmentsGateway } from './investments-gateway';
import { InvestmentsStore } from './investments-store';

/** Tuesday, November 3, 2026. */
const NOW = new Date(2026, 10, 3, 9, 0);

const BUY_MORE: TradeDraft = {
  investmentId: 'petr4',
  date: '2026-11-03',
  kind: 'buy',
  quantityBillionths: 10_000_000_000,
  unitPriceCents: 1200,
};

/** Records reported errors instead of logging them. */
class RecordingErrorHandler extends ErrorHandler {
  readonly errors: unknown[] = [];

  override handleError(error: unknown): void {
    this.errors.push(error);
  }
}

function createStore(gateway = new FakeInvestmentsGateway()) {
  const errors = new RecordingErrorHandler();
  TestBed.configureTestingModule({
    providers: [
      InvestmentsStore,
      { provide: InvestmentsGateway, useValue: gateway },
      { provide: Clock, useValue: new FixedClock(NOW) },
      { provide: IdGenerator, useValue: new SequentialIdGenerator() },
      { provide: ErrorHandler, useValue: errors },
    ],
  });
  return { store: TestBed.inject(InvestmentsStore), gateway, errors };
}

describe('InvestmentsStore loading', () => {
  it("asks for today's portfolio and lists its movements newest first", async () => {
    const { store, gateway } = createStore();
    await Promise.resolve();

    expect(gateway.askedDays).toEqual(['2026-11-03']);
    expect(store.isLoaded()).toBe(true);
    expect(store.movements().map((item) => item.id)).toEqual([
      'dividend-petr4',
      'buy-xpml11',
      'buy-petr4',
    ]);
  });

  it('offers to try again when the portfolio does not arrive', async () => {
    const gateway = new FakeInvestmentsGateway();
    gateway.failure = new Error('offline');
    const { store, errors } = createStore(gateway);
    await Promise.resolve();
    gateway.failure = undefined;

    store.reload();
    await Promise.resolve();

    expect([errors.errors.length, store.hasLoadFailed(), store.isLoaded()]).toEqual([
      1,
      false,
      true,
    ]);
  });
});

describe('InvestmentsStore changes', () => {
  it('sends a trade with a new id and reads the portfolio again once it is stored', async () => {
    const { store, gateway } = createStore();

    const stored = await store.addTrade(BUY_MORE);

    expect([stored, gateway.savedTrades, gateway.askedDays.length]).toEqual([
      true,
      [{ id: 'id-1', draft: BUY_MORE }],
      2,
    ]);
  });

  it('reports a refused change, says it was not stored and does not read again', async () => {
    const { store, gateway, errors } = createStore();
    await Promise.resolve();
    gateway.failure = new Error('Expected a sale of at most 100 units');

    const stored = await store.addTrade({ ...BUY_MORE, kind: 'sell' });

    expect([stored, errors.errors.length, gateway.askedDays.length, store.isSaving()]).toEqual([
      false,
      1,
      1,
      false,
    ]);
  });

  it('keeps the id of an investment being edited and gives a new one otherwise', async () => {
    const { store, gateway } = createStore();

    await store.saveInvestment('petr4', { name: 'PETR4', kind: 'stock' });
    await store.saveInvestment(undefined, { name: 'ITSA4', kind: 'stock' });

    expect(gateway.savedInvestments.map((request) => request.id)).toEqual(['petr4', 'id-1']);
  });

  it('deletes trades, proventos and investments through the gateway', async () => {
    const { store, gateway } = createStore();

    await store.deleteTrade('buy-petr4');
    await store.deleteIncome('dividend-petr4');
    await store.deleteInvestment('xpml11');

    expect([gateway.deletedTrades, gateway.deletedIncomes, gateway.deletedInvestments]).toEqual([
      ['buy-petr4'],
      ['dividend-petr4'],
      ['xpml11'],
    ]);
  });

  it('types and removes the month-end price of an investment and reads the portfolio again', async () => {
    const { store, gateway } = createStore();

    const saved = await store.saveMonthPrice('petr4', '2026-02', 3100);
    const removed = await store.deleteMonthPrice('petr4', '2026-02');

    expect([saved, removed, gateway.savedMonthPrices, gateway.deletedMonthPrices]).toEqual([
      true,
      true,
      [{ investmentId: 'petr4', month: '2026-02', cents: 3100 }],
      [{ investmentId: 'petr4', month: '2026-02' }],
    ]);
    expect(gateway.askedDays.length).toBe(3);
  });

  it('reports a refused month price and says it was not stored', async () => {
    const { store, gateway, errors } = createStore();
    await Promise.resolve();
    gateway.failure = new Error('Expected investment "rdb" to be followed by trades');

    const stored = await store.saveMonthPrice('rdb', '2026-02', 3100);

    expect([stored, errors.errors.length]).toEqual([false, 1]);
  });
});

describe('InvestmentsStore import', () => {
  const BATCH = {
    investments: [
      { id: 'import-inv-vino11', draft: { name: 'VINO11', kind: 'realEstateFund' as const } },
    ],
    trades: [
      {
        id: 'import-buy',
        draft: {
          investmentId: 'import-inv-vino11',
          date: '2026-10-10',
          kind: 'buy' as const,
          quantityBillionths: 10_000_000_000,
          unitPriceCents: 500,
        },
      },
    ],
    incomes: [
      {
        id: 'import-income',
        draft: {
          investmentId: 'import-inv-vino11',
          date: '2026-10-15',
          kind: 'yield' as const,
          amountCents: 500,
        },
      },
    ],
  };

  it('writes the investments, then the trades, then the proventos, and reads the portfolio once', async () => {
    const { store, gateway } = createStore();
    const readsBefore = gateway.askedDays.length;

    const result = await store.importBatch(BATCH);

    expect([
      result,
      gateway.savedInvestments.map((request) => request.id),
      gateway.savedTrades.map((request) => request.id),
      gateway.savedIncomes.map((request) => request.id),
      gateway.askedDays.length - readsBefore,
    ]).toEqual([
      { saved: 3, failed: 0 },
      ['import-inv-vino11'],
      ['import-buy'],
      ['import-income'],
      1,
    ]);
  });

  it('counts and reports what the gateway refuses, without stopping the rest', async () => {
    const { store, gateway, errors } = createStore();
    gateway.failure = new Error('offline');

    const result = await store.importBatch(BATCH);

    // One report for each refused write, and one for the portfolio that could not be read again.
    expect([result, errors.errors.length]).toEqual([{ saved: 0, failed: 3 }, 4]);
  });
});
