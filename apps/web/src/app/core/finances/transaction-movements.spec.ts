import { Investment } from './investments';
import { Transaction } from './transaction';
import {
  isFromTransaction,
  movementIdOf,
  suggestedUnitPriceCents,
  transactionMovement,
} from './transaction-movements';

const STOCK: Investment = { id: 'petr4', name: 'PETR4', kind: 'stock' };
const SAVINGS: Investment = { id: 'cdb', name: 'CDB', kind: 'fixedIncome', tracking: 'balance' };

function transactionOf(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 'a1',
    date: '2026-11-03',
    description: 'PETR4',
    categoryId: 'investments',
    accountId: 'checking',
    amountCents: -38_450,
    investment: {
      investmentId: 'petr4',
      quantityBillionths: 10_000_000_000,
      unitPriceCents: 3_845,
    },
    ...overrides,
  };
}

describe('movementIdOf', () => {
  it('prefixes the transaction id', () => {
    expect(movementIdOf('a1')).toBe('tx-a1');
  });
});

describe('isFromTransaction', () => {
  it('tells a movement recorded by a transaction from one typed on the Investments page', () => {
    expect([isFromTransaction({ id: 'tx-a1' }), isFromTransaction({ id: 'buy-1' })]).toEqual([
      true,
      false,
    ]);
  });
});

describe('transactionMovement', () => {
  it('records money going out as a purchase', () => {
    expect(transactionMovement(transactionOf(), STOCK)).toEqual({
      kind: 'trade',
      trade: {
        id: 'tx-a1',
        investmentId: 'petr4',
        date: '2026-11-03',
        kind: 'buy',
        quantityBillionths: 10_000_000_000,
        unitPriceCents: 3_845,
      },
    });
  });

  it('records money coming in as a sale', () => {
    const movement = transactionMovement(transactionOf({ amountCents: 38_450 }), STOCK);

    expect(movement?.kind === 'trade' && movement.trade.kind).toBe('sell');
  });

  it('records a balance-tracked investment as a deposit of the unsigned amount', () => {
    const transaction = transactionOf({ investment: { investmentId: 'cdb' } });

    expect(transactionMovement(transaction, SAVINGS)).toEqual({
      kind: 'balance',
      entry: {
        id: 'tx-a1',
        investmentId: 'cdb',
        date: '2026-11-03',
        kind: 'deposit',
        amountCents: 38_450,
      },
    });
  });

  it('records money coming out of a balance-tracked investment as a withdrawal', () => {
    const transaction = transactionOf({ amountCents: 5_000, investment: { investmentId: 'cdb' } });

    const movement = transactionMovement(transaction, SAVINGS);

    expect(movement?.kind === 'balance' && movement.entry.kind).toBe('withdrawal');
  });

  it('records nothing for a transaction with no investment', () => {
    expect(transactionMovement(transactionOf({ investment: undefined }), STOCK)).toBeUndefined();
  });

  it('records nothing for a trade without units or price', () => {
    const transaction = transactionOf({ investment: { investmentId: 'petr4' } });

    expect(transactionMovement(transaction, STOCK)).toBeUndefined();
  });
});

describe('suggestedUnitPriceCents', () => {
  it('divides the amount by the units, rounded to the cent', () => {
    expect(suggestedUnitPriceCents(-10_000, 3_000_000_000)).toBe(3_333);
  });

  it('is 0 while the amount or the units are missing', () => {
    expect([
      suggestedUnitPriceCents(0, 1_000_000_000),
      suggestedUnitPriceCents(10_000, undefined),
      suggestedUnitPriceCents(10_000, -1),
    ]).toEqual([0, 0, 0]);
  });
});
