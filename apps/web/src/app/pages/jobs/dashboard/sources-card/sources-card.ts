import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { SourceRow } from '../../../../core/jobs/dashboard-view';
import { SOURCE_LABELS } from '../../../../core/jobs/job-labels';

/**
 * Where the jobs come from: per site, how many jobs and how often it answered.
 * @example <app-sources-card [rows]="view.sources" />
 */
@Component({
  selector: 'app-sources-card',
  imports: [TranslatePipe],
  template: `<section class="ui-card card" [attr.aria-label]="'Where the jobs come from' | t">
    <h2 class="card-title">{{ 'Where the jobs come from' | t }}</h2>
    <table>
      <thead>
        <tr>
          <th scope="col">{{ 'Site' | t }}</th>
          <th scope="col">{{ 'Jobs' | t }}</th>
          <th scope="col" class="rate">{{ 'Responded' | t }}</th>
        </tr>
      </thead>
      <tbody>
        @for (row of rows(); track row.source) {
          <tr>
            <th scope="row">{{ sourceLabels[row.source] | t }}</th>
            <td>
              <span class="jobs">
                <span class="ui-tabular">{{ row.jobs }}</span>
                <span class="track" aria-hidden="true">
                  <span class="fill" [style.width.%]="row.barPercent"></span>
                </span>
              </span>
            </td>
            <td class="rate ui-tabular">
              {{ row.responsePercent === undefined ? '—' : row.responsePercent + '%' }}
            </td>
          </tr>
        }
      </tbody>
    </table>
  </section>`,
  styleUrl: './sources-card.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SourcesCard {
  readonly rows = input.required<readonly SourceRow[]>();

  protected readonly sourceLabels = SOURCE_LABELS;
}
