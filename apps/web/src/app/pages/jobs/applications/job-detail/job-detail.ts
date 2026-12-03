import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  LOCALE_ID,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { shortDateLabel } from '../../../../core/calendar/date-label';
import { fieldValue } from '../../../../core/forms/field-value';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  defaultMoveDay,
  historyNewestFirst,
  isMoveDayAllowed,
  moveDayRange,
  moveTargets,
  suggestedTarget,
} from '../../../../core/jobs/applications-view';
import {
  LEVEL_LABELS,
  SOURCE_LABELS,
  STATUS_LABELS,
  WORK_MODE_LABELS,
} from '../../../../core/jobs/job-labels';
import { JobApplication, JobStatus, STATUSES, skillKey } from '../../../../core/jobs/jobs';

/** A status change the user asked for. */
export interface JobMoveRequest {
  readonly status: JobStatus;
  readonly on: string;
}

/**
 * Everything about one job, with the actions on it: move it to a status on a day, undo the last
 * move, edit and delete. Presentational: the page performs what it emits. Escape closes it.
 * @example <app-job-detail [job]="job" [ownedKeys]="keys()" [today]="today" (moved)="move($event)" />
 */
@Component({
  selector: 'app-job-detail',
  imports: [TranslatePipe],
  templateUrl: './job-detail.html',
  styleUrl: './job-detail.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JobDetail {
  readonly job = input.required<JobApplication>();
  readonly ownedKeys = input.required<ReadonlySet<string>>();
  readonly today = input.required<Date>();
  readonly closed = output();
  readonly moved = output<JobMoveRequest>();
  readonly undone = output();
  readonly edited = output();
  readonly removed = output();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly locale = inject(LOCALE_ID);

  protected readonly sourceLabels = SOURCE_LABELS;
  protected readonly workModeLabels = WORK_MODE_LABELS;
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly levelLabels = LEVEL_LABELS;
  protected readonly isConfirmingDelete = signal(false);
  protected readonly targets = computed(() => moveTargets(this.job().status));
  protected readonly range = computed(() => moveDayRange(this.job(), this.today()));
  protected readonly history = computed(() => historyNewestFirst(this.job()));
  protected readonly canUndo = computed(() => this.job().statusChanges.length > 1);
  protected readonly targetStatus = linkedSignal<JobStatus>(() =>
    suggestedTarget(this.job().status),
  );
  protected readonly day = linkedSignal(() => defaultMoveDay(this.job(), this.today()));
  protected readonly canMove = computed(() => isMoveDayAllowed(this.day(), this.range()));
  protected readonly valueOf = fieldValue;

  constructor() {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('.panel')?.focus());
  }

  protected isOwned(name: string): boolean {
    return this.ownedKeys().has(skillKey(name));
  }

  protected dayLabel(isoDay: string): string {
    return shortDateLabel(isoDay, this.locale);
  }

  protected chooseTarget(value: string): void {
    const status = STATUSES.find((candidate) => candidate === value);
    if (status !== undefined) this.targetStatus.set(status);
  }

  protected submitMove(event: SubmitEvent): void {
    event.preventDefault();
    if (!this.canMove()) return;
    this.moved.emit({ status: this.targetStatus(), on: this.day() });
  }

  protected confirmDelete(): void {
    this.isConfirmingDelete.set(false);
    this.removed.emit();
  }
}
