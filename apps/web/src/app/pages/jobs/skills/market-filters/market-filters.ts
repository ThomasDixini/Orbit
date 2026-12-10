import { ChangeDetectionStrategy, Component, model } from '@angular/core';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  DEFAULT_MARKET_PERIOD,
  MARKET_PERIODS,
  MARKET_REGIONS,
  MarketRegion,
} from '../../../../core/jobs/postings';

/** English labels of the regions; the template runs them through the translator. */
const REGION_LABELS: Readonly<Record<MarketRegion, string>> = {
  all: 'Everywhere',
  brazil: 'Brazil',
  abroad: 'Abroad',
};

/**
 * Period and region chips of the Skills page when it looks at the market. Presentational: the page owns
 * the values, which flow through two-way bindings.
 * @example <app-market-filters [(period)]="period" [(region)]="region" />
 */
@Component({
  selector: 'app-market-filters',
  imports: [TranslatePipe],
  templateUrl: './market-filters.html',
  styleUrl: '../skills-filters/skills-filters.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketFilters {
  /** How many days back the market is looked at. */
  readonly period = model<number>(DEFAULT_MARKET_PERIOD);
  readonly region = model<MarketRegion>('all');

  protected readonly periods = MARKET_PERIODS;
  protected readonly regions = MARKET_REGIONS;
  protected readonly regionLabels = REGION_LABELS;
}
