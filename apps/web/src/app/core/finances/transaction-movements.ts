import {
  BILLIONTHS_PER_UNIT,
  BalanceEntry,
  BalanceEntryKind,
  Investment,
  Trade,
  TradeKind,
  isBalanceTracked,
} from './investments';
import { Transaction } from './transaction';

/** Starts the id of the investment movement a transaction records; the transaction id follows. */
export const TRANSACTION_MOVEMENT_PREFIX = 'tx-';

/** What a transaction records in its investment: a trade, a balance entry, or nothing. */
export type TransactionMovement =
  | { readonly kind: 'trade'; readonly trade: Trade }
  | { readonly kind: 'balance'; readonly entry: BalanceEntry };

/**
 * The id of the movement a transaction records in its investment.
 * @example movementIdOf('a1') // 'tx-a1'
 */
export function movementIdOf(transactionId: string): string {
  return TRANSACTION_MOVEMENT_PREFIX + transactionId;
}

/**
 * Whether a trade or balance entry was recorded by a transaction, so it is edited there and not on the
 * Investments page.
 * @example isFromTransaction({ id: 'tx-a1' }) // true
 */
export function isFromTransaction(movement: { readonly id: string }): boolean {
  return movement.id.startsWith(TRANSACTION_MOVEMENT_PREFIX);
}

/**
 * The movement a transaction records in its investment, as the API keeps it: money going out buys or is
 * deposited, money coming in sells or is withdrawn. Undefined when it moved no investment, or when a
 * trade-tracked investment lacks units or a price.
 * @example transactionMovement(purchase, petr4) // { kind: 'trade', trade: { id: 'tx-a1', kind: 'buy', … } }
 */
export function transactionMovement(
  transaction: Transaction,
  investment: Investment,
): TransactionMovement | undefined {
  const link = transaction.investment;
  if (link === undefined) return undefined;
  const base = { id: movementIdOf(transaction.id), investmentId: link.investmentId };
  const isIncome = transaction.amountCents > 0;
  if (isBalanceTracked(investment)) {
    const kind: BalanceEntryKind = isIncome ? 'withdrawal' : 'deposit';
    const amountCents = Math.abs(transaction.amountCents);
    return { kind: 'balance', entry: { ...base, date: transaction.date, kind, amountCents } };
  }
  const { quantityBillionths, unitPriceCents } = link;
  if (quantityBillionths === undefined || unitPriceCents === undefined) return undefined;
  const kind: TradeKind = isIncome ? 'sell' : 'buy';
  const trade: Trade = {
    ...base,
    date: transaction.date,
    kind,
    quantityBillionths,
    unitPriceCents,
  };
  return { kind: 'trade', trade };
}

/**
 * The price of one unit that makes the units come to the transaction amount, rounded to the cent; 0
 * while either is missing.
 * @example suggestedUnitPriceCents(38450, 10_000_000_000) // 3845
 */
export function suggestedUnitPriceCents(
  amountCents: number | undefined,
  quantityBillionths: number | undefined,
): number {
  if (!amountCents || !quantityBillionths || quantityBillionths <= 0) return 0;
  return Math.round((Math.abs(amountCents) * BILLIONTHS_PER_UNIT) / quantityBillionths);
}
