import { Component, LOCALE_ID, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PartSpending, SplitSpending } from '../../../../core/finances/income-split';
import { formatMoney } from '../../../../core/finances/money';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';

/** One part of the chart: its two bars as shares of the tallest one, and the figures written out. */
interface PartColumn {
  readonly id: string;
  readonly name: string;
  readonly plannedHeight: number;
  readonly spentHeight: number;
  readonly spent: string;
  readonly planned: string;
  readonly isOver: boolean;
  /** What is left of the part, or how far past it the spending went. */
  readonly difference: string;
}

/** Columns comparing, for each part of the income split, what was set for it with what was spent. */
@Component({
  selector: 'app-split-chart',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './split-chart.html',
  styleUrl: './split-chart.css',
})
export class SplitChart {
  readonly spending = input.required<SplitSpending>();

  private readonly locale = inject(LOCALE_ID);
  private readonly peakCents = computed(() =>
    Math.max(1, ...this.spending().parts.flatMap((part) => [part.plannedCents, part.spentCents])),
  );
  protected readonly columns = computed(() =>
    this.spending().parts.map((part) => this.column(part)),
  );
  protected readonly outside = computed(() => {
    const cents = this.spending().outsideCents;
    return cents > 0 ? this.money(cents) : undefined;
  });

  private column(part: PartSpending): PartColumn {
    const leftCents = part.plannedCents - part.spentCents;
    return {
      id: part.id,
      name: part.name,
      plannedHeight: (part.plannedCents / this.peakCents()) * 100,
      spentHeight: (part.spentCents / this.peakCents()) * 100,
      spent: this.money(part.spentCents),
      planned: this.money(part.plannedCents),
      isOver: leftCents < 0,
      difference: this.money(Math.abs(leftCents)),
    };
  }

  private money(cents: number): string {
    return formatMoney(cents, this.locale);
  }
}
