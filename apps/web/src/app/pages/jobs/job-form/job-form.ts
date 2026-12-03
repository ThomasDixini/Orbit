import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { Clock } from '../../../core/calendar/clock';
import { isoDate } from '../../../core/calendar/date-label';
import { fieldValue } from '../../../core/forms/field-value';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { isAcceptableLink } from '../../../core/jobs/job-form-rules';
import { SOURCE_LABELS, STATUS_LABELS, WORK_MODE_LABELS } from '../../../core/jobs/job-labels';
import { latestChangeDay } from '../../../core/jobs/job-progress';
import {
  JOB_NOTES_MAX,
  JOB_TEXT_MAX,
  JOB_URL_MAX,
  JobApplication,
  JobDraft,
  JobRequirement,
  JobSource,
  JobStatus,
  JobWorkMode,
  SOURCES,
  STATUSES,
  WORK_MODES,
} from '../../../core/jobs/jobs';
import { RequirementsEditor } from './requirements-editor/requirements-editor';

const NOTES_ROWS = 5;
const MILLISECONDS_PER_DAY = 86_400_000;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Inline form to create or edit a job application. Presentational: emits the draft. The initial
 * status and day only show when creating, because an existing job keeps its history.
 * @example <app-job-form [job]="null" (saved)="store.save($event.draft, $event.id ?? undefined)" />
 */
@Component({
  selector: 'app-job-form',
  imports: [TranslatePipe, RequirementsEditor],
  templateUrl: './job-form.html',
  styleUrl: './job-form.css',
})
export class JobForm {
  /** The job being edited; `null` when creating one. */
  readonly job = input<JobApplication | null>(null);
  /** `id` is the edited job's id, `null` for a new job. */
  readonly saved = output<{ id: string | null; draft: JobDraft }>();
  readonly cancelled = output();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly clock = inject(Clock);

  constructor() {
    afterNextRender(() =>
      this.host.nativeElement.querySelector<HTMLInputElement>('input[name="title"]')?.focus(),
    );
  }

  protected readonly maxTextLength = JOB_TEXT_MAX;
  protected readonly maxLinkLength = JOB_URL_MAX;
  protected readonly maxNotesLength = JOB_NOTES_MAX;
  protected readonly notesRows = NOTES_ROWS;
  protected readonly sources = SOURCES;
  protected readonly workModes = WORK_MODES;
  protected readonly statuses = STATUSES;
  protected readonly sourceLabels = SOURCE_LABELS;
  protected readonly workModeLabels = WORK_MODE_LABELS;
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly isEditing = computed(() => this.job() !== null);
  /** The API accepts a day up to tomorrow, for people behind UTC whose local day is ahead of it. */
  protected readonly latestDay = isoDate(
    new Date(this.clock.now().getTime() + MILLISECONDS_PER_DAY),
  );

  protected readonly title = linkedSignal(() => this.job()?.title ?? '');
  protected readonly company = linkedSignal(() => this.job()?.company ?? '');
  protected readonly source = linkedSignal<JobSource>(() => this.job()?.source ?? 'linkedIn');
  protected readonly workMode = linkedSignal<JobWorkMode>(() => this.job()?.workMode ?? 'remote');
  protected readonly link = linkedSignal(() => this.job()?.url ?? '');
  protected readonly notes = linkedSignal(() => this.job()?.notes ?? '');
  protected readonly requirements = linkedSignal<readonly JobRequirement[]>(
    () => this.job()?.requirements ?? [],
  );
  protected readonly initialStatus = linkedSignal<JobStatus>(() => this.job()?.status ?? 'saved');
  protected readonly day = linkedSignal(() => this.initialDay());

  protected readonly canSave = computed(
    () =>
      this.isTextValid(this.title()) &&
      this.isTextValid(this.company()) &&
      isAcceptableLink(this.link()) &&
      this.notes().length <= JOB_NOTES_MAX &&
      this.isDayValid(),
  );

  protected submit(event: SubmitEvent): void {
    event.preventDefault();
    if (!this.canSave()) return;
    this.saved.emit({ id: this.job()?.id ?? null, draft: this.buildDraft() });
  }

  protected chooseSource(value: string): void {
    const source = SOURCES.find((candidate) => candidate === value);
    if (source !== undefined) this.source.set(source);
  }

  protected chooseWorkMode(value: string): void {
    const mode = WORK_MODES.find((candidate) => candidate === value);
    if (mode !== undefined) this.workMode.set(mode);
  }

  protected chooseStatus(value: string): void {
    const status = STATUSES.find((candidate) => candidate === value);
    if (status !== undefined) this.initialStatus.set(status);
  }

  protected readonly valueOf = fieldValue;

  private buildDraft(): JobDraft {
    const link = this.link().trim();
    return {
      title: this.title().trim(),
      company: this.company().trim(),
      source: this.source(),
      workMode: this.workMode(),
      ...(link === '' ? {} : { url: link }),
      notes: this.notes(),
      requirements: this.requirements(),
      initialStatus: this.initialStatus(),
      on: this.day(),
    };
  }

  private initialDay(): string {
    const job = this.job();
    return job === null ? isoDate(this.clock.now()) : latestChangeDay(job);
  }

  private isTextValid(text: string): boolean {
    return text.trim() !== '' && text.length <= JOB_TEXT_MAX;
  }

  private isDayValid(): boolean {
    if (this.isEditing()) return true;
    return ISO_DAY.test(this.day()) && this.day() <= this.latestDay;
  }
}
