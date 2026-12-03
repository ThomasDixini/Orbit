import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { pluralKey } from '../../../../core/jobs/count-text';
import { toPercent } from '../../../../core/jobs/dashboard-view';
import { JobSearchSummary } from '../../../../core/jobs/job-search-summary';

/**
 * The four numbers at the top of the Dashboard: applications sent, in progress, response rate and
 * interviews.
 * @example <app-stat-tiles [summary]="view.summary" />
 */
@Component({
  selector: 'app-stat-tiles',
  imports: [TranslatePipe],
  template: `<section class="tiles" [attr.aria-label]="'Your search in numbers' | t">
    <div class="tile">
      <p class="label">{{ 'Applications sent' | t }}</p>
      <p class="value ui-tabular">{{ summary().applied }}</p>
      <p class="caption">
        {{ savedKey() | t: { count: summary().savedToApply } }}
      </p>
    </div>
    <div class="tile">
      <p class="label">{{ 'In progress' | t }}</p>
      <p class="value ui-tabular">{{ summary().inProgress }}</p>
      <p class="caption">{{ 'In review or interview' | t }}</p>
    </div>
    <div class="tile">
      <p class="label">{{ 'Response rate' | t }}</p>
      <p class="value ui-tabular">{{ responseRate() }}</p>
      <p class="caption">
        {{ respondedKey() | t: { responded: summary().responded, applied: summary().applied } }}
      </p>
    </div>
    <div class="tile">
      <p class="label">{{ 'Interviews' | t }}</p>
      <p class="value ui-tabular">{{ summary().interviews }}</p>
      <p class="caption">{{ '{rate} of applications' | t: { rate: interviewRate() } }}</p>
    </div>
  </section>`,
  styleUrl: './stat-tiles.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatTiles {
  readonly summary = input.required<JobSearchSummary>();

  protected readonly savedKey = computed(() =>
    pluralKey(this.summary().savedToApply, '1 saved to apply', '{count} saved to apply'),
  );
  protected readonly respondedKey = computed(() =>
    pluralKey(
      this.summary().applied,
      '{responded} of 1 responded',
      '{responded} of {applied} responded',
    ),
  );
  protected readonly responseRate = computed(() => `${toPercent(this.summary().responseRate)}%`);
  protected readonly interviewRate = computed(() => `${toPercent(this.summary().interviewRate)}%`);
}
