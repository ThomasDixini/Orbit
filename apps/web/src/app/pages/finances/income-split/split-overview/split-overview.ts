import { formatNumber } from '@angular/common';
import { Component, LOCALE_ID, computed, inject, input, output, signal } from '@angular/core';
import {
  IncomeSplit,
  SPLIT_COLORS,
  SplitPreset,
  SplitStatus,
  partCents,
  totalPercent,
} from '../../../../core/finances/income-split';
import { formatMoney } from '../../../../core/finances/money';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';

/** Percentages are written with up to two decimal places. */
const PERCENT_DIGITS = '1.0-2';

/** Parts narrower than this show no percentage inside their segment. */
const MIN_LABELLED_PERCENT = 8;

/** One colored segment of the distribution bar. */
interface BarSegment {
  readonly id: string;
  readonly name: string;
  readonly percent: number;
  readonly color: string;
  readonly inside: string;
  readonly detail: string;
}

/**
 * How the income is shared as one bar of colored segments, with whether it adds up to 100% and ready
 * made splits to start from.
 */
@Component({
  selector: 'app-split-overview',
  imports: [TranslatePipe],
  templateUrl: './split-overview.html',
  styleUrl: './split-overview.css',
})
export class SplitOverview {
  readonly split = input.required<IncomeSplit>();
  readonly status = input.required<SplitStatus>();
  readonly presets = input.required<readonly SplitPreset[]>();
  readonly applyPreset = output<SplitPreset>();

  private readonly locale = inject(LOCALE_ID);
  protected readonly hoveredId = signal<string | undefined>(undefined);

  protected readonly segments = computed<BarSegment[]>(() =>
    this.split()
      .parts.filter((part) => part.percent > 0)
      .map((part) => ({
        id: part.id,
        name: part.name,
        percent: part.percent,
        color: SPLIT_COLORS[part.color].hex,
        inside: part.percent >= MIN_LABELLED_PERCENT ? `${this.number(part.percent)}%` : '',
        detail: `${this.number(part.percent)}% · ${formatMoney(partCents(this.split().baseIncomeCents, part.percent), this.locale)}`,
      })),
  );
  protected readonly freePercent = computed(() => {
    const status = this.status();
    return status.kind === 'short' ? status.percent : 0;
  });
  protected readonly statusText = computed(() => this.describe(this.status()));
  protected readonly barLabel = computed(() => {
    const parts = this.split().parts.map((part) => `${part.name} ${this.number(part.percent)}%`);
    return `Income split: ${parts.join(', ')}. Total ${this.number(totalPercent(this.split().parts))}%.`;
  });

  private describe(status: SplitStatus): string {
    if (status.kind === 'balanced') return '100% assigned';
    if (status.kind === 'over') return `${this.number(status.percent)}% over the total`;
    const cents = formatMoney(status.cents, this.locale);
    const left = this.number(status.percent);
    return this.split().baseIncomeCents > 0
      ? `${left}% left · ${cents} with no destination`
      : `${left}% left with no destination`;
  }

  private number(percent: number): string {
    return formatNumber(percent, this.locale, PERCENT_DIGITS);
  }
}
