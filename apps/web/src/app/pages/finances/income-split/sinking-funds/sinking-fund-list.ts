import {
  Component,
  LOCALE_ID,
  ChangeDetectionStrategy,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { shortDateLabel } from '../../../../core/calendar/date-label';
import { FinanceCategory, namesById } from '../../../../core/finances/finance-references';
import { formatMoney } from '../../../../core/finances/money';
import { SinkingFund, SinkingFundClosureChoice } from '../../../../core/finances/sinking-funds';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';

/** What to do with what a fund's finished cycle left beyond its bill. */
export interface ClosureDecision {
  readonly fund: SinkingFund;
  readonly choice: SinkingFundClosureChoice;
}

/**
 * The sinking funds section: one row per fund with what its transactions set aside against what should
 * be set aside by now, and the monthly amount to set aside. A finished cycle that left money beyond its
 * bill asks whether to start from zero or carry it over. Presentational only; the page owns the data
 * and the actions.
 *
 * @example <app-sinking-fund-list [funds]="funds()" [totalMonthlyCents]="total()" [categories]="categories()" />
 */
@Component({
  selector: 'app-sinking-fund-list',
  imports: [TranslatePipe],
  templateUrl: './sinking-fund-list.html',
  styleUrl: './sinking-fund-list.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SinkingFundList {
  readonly funds = input.required<readonly SinkingFund[]>();
  readonly totalMonthlyCents = input.required<number>();
  readonly categories = input.required<readonly FinanceCategory[]>();
  readonly add = output<void>();
  readonly edit = output<SinkingFund>();
  readonly remove = output<SinkingFund>();
  readonly decide = output<ClosureDecision>();

  private readonly locale = inject(LOCALE_ID);
  private readonly categoryNames = computed(() => namesById(this.categories()));

  protected money(cents: number): string {
    return formatMoney(cents, this.locale);
  }

  protected dueDate(fund: SinkingFund): string {
    return this.day(fund.schedule.nextDueDate);
  }

  protected day(isoDay: string): string {
    return shortDateLabel(isoDay, this.locale);
  }

  /** Whole percent of the bill really set aside, from 0 to 100 so an over-saved fund reads as complete. */
  protected percent(fund: SinkingFund): number {
    if (fund.amountCents <= 0) return 0;
    const ratio = Math.round((fund.depositedCents / fund.amountCents) * 100);
    return Math.min(100, Math.max(0, ratio));
  }

  /** How far what was set aside falls short of what should be by now; 0 when on track or ahead. */
  protected shortfallCents(fund: SinkingFund): number {
    return Math.max(0, fund.savedCents - fund.depositedCents);
  }

  /** Empty when the category is unknown, like the bill rows do. */
  protected categoryName(fund: SinkingFund): string {
    return this.categoryNames().get(fund.categoryId) ?? '';
  }
}
