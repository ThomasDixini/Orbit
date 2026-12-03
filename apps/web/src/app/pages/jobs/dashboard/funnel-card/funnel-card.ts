import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { BestSource, FunnelRow } from '../../../../core/jobs/dashboard-view';
import { SOURCE_LABELS } from '../../../../core/jobs/job-labels';

/**
 * The application funnel as one bar per step, and the site that got the most answers.
 * @example <app-funnel-card [rows]="view.funnel" [bestSource]="view.bestSource" />
 */
@Component({
  selector: 'app-funnel-card',
  imports: [TranslatePipe],
  template: `<section class="ui-card card" [attr.aria-label]="'Application funnel' | t">
    <h2 class="card-title">{{ 'Application funnel' | t }}</h2>
    <ul class="list">
      @for (row of rows(); track row.step) {
        <li class="step">
          <span class="step-text">
            <span>{{ row.label | t }}</span>
            <span class="ui-tabular">{{ row.count }} · {{ row.percent }}%</span>
          </span>
          <span class="track" aria-hidden="true">
            <span class="fill" [style.width.%]="row.percent"></span>
          </span>
        </li>
      }
    </ul>
    @if (bestSourceLabel(); as source) {
      <p class="best ui-muted">
        {{
          '{source} is the site with most answers so far: {rate} of the applications sent there.'
            | t: { source: (source | t), rate: bestRate() }
        }}
      </p>
    }
  </section>`,
  styleUrl: './funnel-card.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FunnelCard {
  readonly rows = input.required<readonly FunnelRow[]>();
  readonly bestSource = input<BestSource | undefined>(undefined);

  protected readonly bestSourceLabel = computed(() => {
    const best = this.bestSource();
    return best === undefined ? undefined : SOURCE_LABELS[best.source];
  });
  protected readonly bestRate = computed(() => `${this.bestSource()?.percent ?? 0}%`);
}
