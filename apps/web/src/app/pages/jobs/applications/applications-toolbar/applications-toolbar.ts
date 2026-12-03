import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { fieldValue } from '../../../../core/forms/field-value';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { ApplicationsView } from '../../../../core/jobs/applications-view';
import { SOURCE_LABELS } from '../../../../core/jobs/job-labels';
import { JobSource, SOURCES } from '../../../../core/jobs/jobs';

/** One option of the Board/List toggle. */
interface ViewOption {
  readonly value: ApplicationsView;
  readonly label: string;
}

/**
 * Search box, Board/List toggle and source chips of the Applications page. Presentational: the
 * page owns the values, which flow through two-way bindings.
 * @example <app-applications-toolbar [counts]="counts()" [total]="total()" [(search)]="search" />
 */
@Component({
  selector: 'app-applications-toolbar',
  imports: [TranslatePipe],
  templateUrl: './applications-toolbar.html',
  styleUrl: './applications-toolbar.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApplicationsToolbar {
  /** How many jobs each source has among all jobs, not only the filtered ones. */
  readonly counts = input.required<Readonly<Record<JobSource, number>>>();
  readonly total = input.required<number>();
  readonly search = model('');
  readonly view = model<ApplicationsView>('board');
  /** The source being shown; undefined shows every site. */
  readonly source = model<JobSource | undefined>(undefined);

  protected readonly viewOptions: readonly ViewOption[] = [
    { value: 'board', label: 'Board' },
    { value: 'list', label: 'List' },
  ];
  protected readonly sourceLabels = SOURCE_LABELS;
  protected readonly sourcesWithJobs = computed(() =>
    SOURCES.filter((source) => this.counts()[source] > 0),
  );
  protected readonly valueOf = fieldValue;
}
