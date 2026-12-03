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
import { SOURCE_LABELS, WORK_MODE_LABELS } from '../../../../core/jobs/job-labels';
import { RequirementMatch, latestChangeDay } from '../../../../core/jobs/job-progress';
import { JobApplication } from '../../../../core/jobs/jobs';

/**
 * One job on the board. Opens the detail on click, Enter or Space, and can be dragged to another
 * column; the keyboard route to move it is the detail panel.
 * @example <app-job-card [job]="job" [match]="match" (opened)="open(job.id)" />
 */
@Component({
  selector: 'app-job-card',
  imports: [TranslatePipe],
  templateUrl: './job-card.html',
  styleUrl: './job-card.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JobCard {
  readonly job = input.required<JobApplication>();
  readonly match = input.required<RequirementMatch>();
  readonly opened = output();
  readonly dragStarted = output<DragEvent>();
  readonly dragEnded = output();

  private readonly locale = inject(LOCALE_ID);

  protected readonly sourceLabels = SOURCE_LABELS;
  protected readonly workModeLabels = WORK_MODE_LABELS;
  protected readonly lastMove = computed(() =>
    shortDateLabel(latestChangeDay(this.job()), this.locale),
  );

  protected open(event: Event): void {
    event.preventDefault();
    this.opened.emit();
  }
}
