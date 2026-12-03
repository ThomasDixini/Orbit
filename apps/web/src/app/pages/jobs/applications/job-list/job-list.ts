import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { shortDateLabel } from '../../../../core/calendar/date-label';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { JobRow, buildJobRows } from '../../../../core/jobs/applications-view';
import { SOURCE_LABELS, STATUS_LABELS, WORK_MODE_LABELS } from '../../../../core/jobs/job-labels';
import { JobApplication } from '../../../../core/jobs/jobs';

/**
 * The jobs as a table, in the order of the board columns read one after the other.
 * @example <app-job-list [jobs]="jobs()" [ownedKeys]="keys()" (opened)="open($event)" />
 */
@Component({
  selector: 'app-job-list',
  imports: [TranslatePipe],
  templateUrl: './job-list.html',
  styleUrl: './job-list.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JobList {
  readonly jobs = input.required<readonly JobApplication[]>();
  readonly ownedKeys = input.required<ReadonlySet<string>>();
  readonly opened = output<string>();

  private readonly locale = inject(LOCALE_ID);

  protected readonly sourceLabels = SOURCE_LABELS;
  protected readonly workModeLabels = WORK_MODE_LABELS;
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly rows = computed(() => buildJobRows(this.jobs(), this.ownedKeys()));

  protected matchLabel(row: JobRow): string {
    return row.match.total === 0 ? '—' : `${row.match.met}/${row.match.total}`;
  }

  protected dayLabel(row: JobRow): string {
    return shortDateLabel(row.lastMove, this.locale);
  }

  protected open(id: string, event: Event): void {
    event.preventDefault();
    this.opened.emit(id);
  }
}
