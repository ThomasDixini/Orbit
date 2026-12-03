import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { LoadFailed } from '../../../components/load-failed/load-failed';
import { PageHeading } from '../../../components/page-heading/page-heading';
import { Clock } from '../../../core/calendar/clock';
import { isoDate } from '../../../core/calendar/date-label';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { ApplicationsView, countSentAndSaved } from '../../../core/jobs/applications-view';
import { countText } from '../../../core/jobs/count-text';
import { countBySource, filterJobs } from '../../../core/jobs/job-filters';
import { JobApplication, JobDraft, JobSource } from '../../../core/jobs/jobs';
import { JobsStore } from '../../../core/jobs/jobs-store';
import { JobForm } from '../job-form/job-form';
import { ApplicationsToolbar } from './applications-toolbar/applications-toolbar';
import { JobBoard, JobDrop } from './job-board/job-board';
import { JobDetail, JobMoveRequest } from './job-detail/job-detail';
import { JobList } from './job-list/job-list';

/** What the panel above the jobs shows: the new job form, or one job's detail or edit form. */
type ApplicationsPanel =
  | { readonly kind: 'new' }
  | { readonly kind: 'detail'; readonly id: string }
  | { readonly kind: 'edit'; readonly id: string }
  | null;

/**
 * Job applications as a board by status or a list, with search and site filters. A job opens in a
 * detail panel where it can be moved, edited or deleted. The form stays open until the API accepts
 * the save, so a failure never loses what was typed.
 */
@Component({
  selector: 'app-applications',
  imports: [
    TranslatePipe,
    PageHeading,
    LoadFailed,
    JobForm,
    ApplicationsToolbar,
    JobBoard,
    JobList,
    JobDetail,
  ],
  providers: [JobsStore],
  templateUrl: './applications.html',
  styleUrl: './applications.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Applications {
  protected readonly store = inject(JobsStore);
  private readonly clock = inject(Clock);
  /** The saves accepted when a save was sent; the form closes once the count grows past it. */
  private readonly savesAtSend = signal<number | null>(null);

  protected readonly search = signal('');
  protected readonly source = signal<JobSource | undefined>(undefined);
  protected readonly view = signal<ApplicationsView>('board');
  protected readonly panel = signal<ApplicationsPanel>(null);

  protected readonly counts = computed(() => countBySource(this.store.jobs()));
  protected readonly visibleJobs = computed(() =>
    filterJobs(this.store.jobs(), {
      search: this.search(),
      source: this.source(),
      onlyAdvanced: false,
    }),
  );
  protected readonly subtitle = computed(() => {
    const { sent, saved } = countSentAndSaved(this.store.jobs());
    const savedText = countText(saved, '1 saved to apply', '{count} saved to apply');
    return `${countText(sent, '1 sent', '{count} sent')} · ${savedText}`;
  });
  protected readonly isFormOpen = computed(() => this.panel()?.kind === 'new' || this.isEditing());
  protected readonly selectedJob = computed(() => this.jobOfPanel('detail'));
  protected readonly editedJob = computed(() => this.jobOfPanel('edit'));
  protected readonly today = computed(() => this.clock.now());

  constructor() {
    effect(() => this.closeFormAfterSave());
  }

  protected openForm(): void {
    this.savesAtSend.set(null);
    this.panel.set({ kind: 'new' });
  }

  protected openDetail(id: string): void {
    this.savesAtSend.set(null);
    this.panel.set({ kind: 'detail', id });
  }

  protected closePanel(): void {
    this.savesAtSend.set(null);
    this.panel.set(null);
  }

  protected editJob(job: JobApplication): void {
    this.savesAtSend.set(null);
    this.panel.set({ kind: 'edit', id: job.id });
  }

  /** Leaves the edit form for the job's detail; a new job's form just closes. */
  protected cancelForm(): void {
    const panel = this.panel();
    if (panel?.kind === 'edit') this.openDetail(panel.id);
    else this.closePanel();
  }

  /**
   * Sends the form's job. The form stays open until the API accepts it.
   * @example this.saveJob({ id: null, draft })
   */
  protected saveJob(saved: { id: string | null; draft: JobDraft }): void {
    this.savesAtSend.set(this.store.savedCount());
    this.store.save(saved.draft, saved.id ?? undefined);
  }

  protected moveJob(id: string, request: JobMoveRequest): void {
    this.store.move(id, request.status, request.on);
  }

  /** A card dropped on another column moves to it today. */
  protected dropJob(drop: JobDrop): void {
    this.store.move(drop.id, drop.status, isoDate(this.clock.now()));
  }

  protected undoMove(id: string): void {
    this.store.undoMove(id);
  }

  protected removeJob(id: string): void {
    this.closePanel();
    this.store.remove(id);
  }

  private isEditing(): boolean {
    return this.panel()?.kind === 'edit';
  }

  private jobOfPanel(kind: 'detail' | 'edit'): JobApplication | null {
    const panel = this.panel();
    if (panel?.kind !== kind) return null;
    return this.store.jobs().find((job) => job.id === panel.id) ?? null;
  }

  private closeFormAfterSave(): void {
    const awaited = this.savesAtSend();
    if (awaited === null || this.store.savedCount() === awaited) return;
    untracked(() => this.cancelForm());
  }
}
