import { ErrorHandler, Injectable, computed, inject, signal } from '@angular/core';
import { Observable, forkJoin } from 'rxjs';
import { IdGenerator } from '../ids/id-generator';
import { JobApplication, JobDraft, JobStatus, OwnedSkill, skillKey } from './jobs';
import { JobsGateway } from './jobs-gateway';

/** Newest update first; ISO timestamps compare correctly as strings, ties fall back to the id. */
function sorted(jobs: readonly JobApplication[]): readonly JobApplication[] {
  return [...jobs].sort(
    (a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id),
  );
}

/**
 * The job applications and owned skills on the Jobs pages. Provided by the page: it reads both
 * lists when created. Not optimistic, because the timestamps are decided by the API; the screen
 * follows its answers.
 */
@Injectable()
export class JobsStore {
  private readonly gateway = inject(JobsGateway);
  private readonly ids = inject(IdGenerator);
  private readonly errorHandler = inject(ErrorHandler);
  private readonly jobList = signal<readonly JobApplication[]>([]);
  private readonly skillList = signal<readonly OwnedSkill[]>([]);
  private readonly loaded = signal(false);
  private readonly loadFailed = signal(false);
  private readonly actionFailed = signal(false);
  private readonly saves = signal(0);
  /** Counts load requests, so an answer overtaken by a newer one is dropped. */
  private loadRequest = 0;

  readonly jobs = this.jobList.asReadonly();
  readonly ownedSkills = this.skillList.asReadonly();
  readonly ownedSkillKeys = computed<ReadonlySet<string>>(
    () => new Set(this.skillList().map((skill) => skill.key)),
  );
  readonly isLoaded = this.loaded.asReadonly();
  readonly hasLoadFailed = this.loadFailed.asReadonly();
  readonly hasActionFailed = this.actionFailed.asReadonly();
  /** How many saves the API has accepted; a form waits for it to grow to know its save went through. */
  readonly savedCount = this.saves.asReadonly();

  constructor() {
    this.load();
  }

  /**
   * Loads again after a failed load.
   * @example store.reload()
   */
  reload(): void {
    this.loadFailed.set(false);
    this.load();
  }

  /**
   * Creates a job (a new id is generated when none is given) or edits the details of the one with that id.
   * @example store.save({ title: 'Dev', company: 'Acme', source: 'gupy', workMode: 'remote', requirements: [], initialStatus: 'saved', on: '2026-11-03' })
   */
  save(draft: JobDraft, id?: string): void {
    const jobId = id ?? this.ids.next();
    this.change(this.gateway.save(jobId, draft), (job) => {
      this.upsert(job);
      this.saves.update((count) => count + 1);
    });
  }

  /**
   * Records the job entering a status on a day.
   * @example store.move('job-acme', 'interview', '2026-11-10')
   */
  move(id: string, status: JobStatus, on: string): void {
    this.change(this.gateway.move(id, status, on), (job) => this.upsert(job));
  }

  /**
   * Takes back the latest status change of a job.
   * @example store.undoMove('job-acme')
   */
  undoMove(id: string): void {
    this.change(this.gateway.undoMove(id), (job) => this.upsert(job));
  }

  /**
   * Deletes a job.
   * @example store.remove('job-acme')
   */
  remove(id: string): void {
    this.change(this.gateway.delete(id), () =>
      this.jobList.update((jobs) => jobs.filter((job) => job.id !== id)),
    );
  }

  /**
   * Marks a skill as owned or not owned.
   * @example store.setSkillOwned('C#', true)
   */
  setSkillOwned(name: string, owned: boolean): void {
    if (owned) {
      this.change(this.gateway.addOwnedSkill(name), (skill) => this.addSkill(skill));
      return;
    }
    this.change(this.gateway.removeOwnedSkill(name), () => this.dropSkill(name));
  }

  private change<TAnswer>(
    request: Observable<TAnswer>,
    onAccepted: (answer: TAnswer) => void,
  ): void {
    this.actionFailed.set(false);
    request.subscribe({
      next: onAccepted,
      error: (error: unknown) => this.failAction(error),
    });
  }

  private upsert(job: JobApplication): void {
    this.jobList.update((jobs) => sorted([...jobs.filter((known) => known.id !== job.id), job]));
  }

  private addSkill(skill: OwnedSkill): void {
    this.skillList.update((skills) => [
      ...skills.filter((known) => known.key !== skill.key),
      skill,
    ]);
  }

  private dropSkill(name: string): void {
    const key = skillKey(name);
    this.skillList.update((skills) => skills.filter((skill) => skill.key !== key));
  }

  private failAction(error: unknown): void {
    this.actionFailed.set(true);
    this.errorHandler.handleError(error);
  }

  private load(): void {
    const request = ++this.loadRequest;
    forkJoin([this.gateway.list(), this.gateway.listOwnedSkills()]).subscribe({
      next: ([jobs, skills]) => {
        if (request !== this.loadRequest) return;
        this.jobList.set(sorted(jobs));
        this.skillList.set(skills);
        this.loaded.set(true);
      },
      error: (error: unknown) => {
        if (request !== this.loadRequest) return;
        this.loadFailed.set(true);
        this.errorHandler.handleError(error);
      },
    });
  }
}
