import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { groupByStatus } from '../../../../core/jobs/job-filters';
import { STATUS_LABELS } from '../../../../core/jobs/job-labels';
import { RequirementMatch, requirementMatch } from '../../../../core/jobs/job-progress';
import { JobApplication, JobStatus } from '../../../../core/jobs/jobs';
import { JobCard } from '../job-card/job-card';

/** A card dropped on a column. */
export interface JobDrop {
  readonly id: string;
  readonly status: JobStatus;
}

/**
 * One column per status with its job cards. Dragging a card onto another column emits the move;
 * dropping it on its own column does nothing.
 * @example <app-job-board [jobs]="jobs()" [ownedKeys]="keys()" (moved)="move($event)" />
 */
@Component({
  selector: 'app-job-board',
  imports: [TranslatePipe, JobCard],
  templateUrl: './job-board.html',
  styleUrl: './job-board.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JobBoard {
  readonly jobs = input.required<readonly JobApplication[]>();
  readonly ownedKeys = input.required<ReadonlySet<string>>();
  readonly opened = output<string>();
  readonly moved = output<JobDrop>();

  protected readonly statusLabels = STATUS_LABELS;
  protected readonly columns = computed(() => groupByStatus(this.jobs()));
  protected readonly dragOverStatus = signal<JobStatus | null>(null);
  private readonly draggedId = signal<string | null>(null);

  protected matchOf(job: JobApplication): RequirementMatch {
    return requirementMatch(job, this.ownedKeys());
  }

  protected startDrag(job: JobApplication, event: DragEvent): void {
    this.draggedId.set(job.id);
    event.dataTransfer?.setData('text/plain', job.id);
  }

  protected endDrag(): void {
    this.draggedId.set(null);
    this.dragOverStatus.set(null);
  }

  protected allowDrop(status: JobStatus, event: DragEvent): void {
    if (this.draggedId() === null) return;
    event.preventDefault();
    this.dragOverStatus.set(status);
  }

  protected drop(status: JobStatus, event: DragEvent): void {
    event.preventDefault();
    const id = this.draggedId();
    this.endDrag();
    if (id === null) return;
    const job = this.jobs().find((candidate) => candidate.id === id);
    if (job === undefined || job.status === status) return;
    this.moved.emit({ id, status });
  }
}
