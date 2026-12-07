import { Component, LOCALE_ID, inject, input, output } from '@angular/core';
import { longDateLabel, parseIsoDate } from '../../../../core/calendar/date-label';
import { formatSignedMoney } from '../../../../core/finances/money';
import { Transaction } from '../../../../core/finances/transaction';
import { TransactionDay } from '../../../../core/finances/transaction-days';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';

/**
 * The month's transactions grouped by day, each day with its total; a row opens it for editing. A
 * transfer (money that only moved between accounts) shows muted: it is neither income nor an expense.
 * A row also names the sinking fund or investment its money went to.
 */
@Component({
  selector: 'app-transaction-history',
  imports: [TranslatePipe],
  templateUrl: './transaction-history.html',
  styleUrl: './transaction-history.css',
})
export class TransactionHistory {
  readonly days = input.required<readonly TransactionDay[]>();
  readonly categoryNames = input.required<ReadonlyMap<string, string>>();
  readonly accountNames = input.required<ReadonlyMap<string, string>>();
  /** The categories that only move money. */
  readonly transferIds = input<ReadonlySet<string>>(new Set());
  /** Sinking fund and investment names by id. */
  readonly linkNames = input<ReadonlyMap<string, string>>(new Map());
  readonly edit = output<Transaction>();

  protected isTransfer(transaction: Transaction): boolean {
    return this.transferIds().has(transaction.categoryId);
  }

  private readonly locale = inject(LOCALE_ID);

  /** The fund or investment the money went to, when the row is linked to one that is known. */
  protected linkName(transaction: Transaction): string | undefined {
    const id = transaction.sinkingFundId ?? transaction.investment?.investmentId;
    return id === undefined ? undefined : this.linkNames().get(id);
  }

  protected dayLabel(isoDay: string): string {
    return longDateLabel(parseIsoDate(isoDay), this.locale);
  }

  protected signed(cents: number): string {
    return formatSignedMoney(cents, this.locale);
  }

  /**
   * What a screen reader says for a row: the parts are separate elements, which it would otherwise
   * read run together ("GroceriesCredit card").
   */
  protected rowLabel(transaction: Transaction): string {
    const parts = [
      transaction.description,
      this.accountNames().get(transaction.accountId),
      this.categoryNames().get(transaction.categoryId),
      this.signed(transaction.amountCents),
    ];
    return `Edit ${parts.filter((part) => part !== undefined).join(', ')}`;
  }
}
