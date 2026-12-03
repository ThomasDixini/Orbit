import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { LoadFailed } from '../../../components/load-failed/load-failed';
import { PageHeading } from '../../../components/page-heading/page-heading';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { STATUS_LABELS } from '../../../core/jobs/job-labels';
import { JobDraft } from '../../../core/jobs/jobs';
import { JobsStore } from '../../../core/jobs/jobs-store';
import { JobForm } from '../job-form/job-form';

/**
 * Job applications. For now a plain list with the "New job" form; the board replaces the list later.
 * The form stays open until the API accepts the save, so a failure never loses what was typed.
 */
@Component({
  selector: 'app-applications',
  imports: [TranslatePipe, PageHeading, LoadFailed, JobForm],
  providers: [JobsStore],
  templateUrl: './applications.html',
  styleUrl: './applications.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Applications {
  protected readonly store = inject(JobsStore);
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly isFormOpen = signal(false);
  /** The saves accepted when a save was sent; the form closes once the count grows past it. */
  private readonly savesAtSend = signal<number | null>(null);

  constructor() {
    effect(() => this.closeFormAfterSave());
  }

  protected openForm(): void {
    this.savesAtSend.set(null);
    this.isFormOpen.set(true);
  }

  protected closeForm(): void {
    this.isFormOpen.set(false);
  }

  /**
   * Sends the form's job. The form stays open until the API accepts it.
   * @example this.saveJob({ id: null, draft })
   */
  protected saveJob(saved: { id: string | null; draft: JobDraft }): void {
    this.savesAtSend.set(this.store.savedCount());
    this.store.save(saved.draft, saved.id ?? undefined);
  }

  private closeFormAfterSave(): void {
    const awaited = this.savesAtSend();
    if (awaited === null || this.store.savedCount() === awaited) return;
    untracked(() => this.closeForm());
  }
}
