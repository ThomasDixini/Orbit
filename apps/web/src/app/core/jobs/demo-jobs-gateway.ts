import { Injectable, inject } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { Clock } from '../calendar/clock';
import { JobApplication, JobDraft, JobStatus, OwnedSkill, skillKey } from './jobs';
import { seedJobs, seedOwnedSkills } from './demo-jobs-seed';
import { JobsGateway } from './jobs-gateway';

/** Newest update first, ties by id, like the API lists them. */
function byUpdatedThenId(first: JobApplication, second: JobApplication): number {
  return second.updatedAt.localeCompare(first.updatedAt) || first.id.localeCompare(second.id);
}

function refuse<TAnswer>(message: string): Observable<TAnswer> {
  return throwError(() => new Error(message));
}

/**
 * Jobs and owned skills kept in memory by the demo; nothing is sent anywhere. It starts with a
 * realistic job search, dated from the demo clock, and follows the API's rules for saving, moving
 * and undoing.
 */
@Injectable()
export class DemoJobsGateway extends JobsGateway {
  private readonly clock = inject(Clock);
  private jobs: readonly JobApplication[] = seedJobs(this.clock.now());
  private skills: readonly OwnedSkill[] = seedOwnedSkills();

  override list(): Observable<readonly JobApplication[]> {
    return of([...this.jobs].sort(byUpdatedThenId));
  }

  override save(id: string, draft: JobDraft): Observable<JobApplication> {
    const known = this.find(id);
    return of(this.store(known ? this.edited(known, draft) : this.created(id, draft)));
  }

  override move(id: string, status: JobStatus, on: string): Observable<JobApplication> {
    const known = this.find(id);
    if (known === undefined) return refuse(`Unknown job "${id}", expected an existing id`);
    if (known.status === status) return of(known);
    const last = known.statusChanges[known.statusChanges.length - 1];
    if (on < last.on) {
      return refuse(`Expected the status change day to be ${last.on} or later, received "${on}"`);
    }
    const statusChanges = [...known.statusChanges, { status, on }];
    return of(this.store({ ...known, status, statusChanges, updatedAt: this.now() }));
  }

  override undoMove(id: string): Observable<JobApplication> {
    const known = this.find(id);
    if (known === undefined) return refuse(`Unknown job "${id}", expected an existing id`);
    if (known.statusChanges.length < 2) {
      return refuse(
        `Expected a job with at least 2 status changes, received ${known.statusChanges.length}`,
      );
    }
    const statusChanges = known.statusChanges.slice(0, -1);
    const status = statusChanges[statusChanges.length - 1].status;
    return of(this.store({ ...known, status, statusChanges, updatedAt: this.now() }));
  }

  override delete(id: string): Observable<void> {
    this.jobs = this.jobs.filter((job) => job.id !== id);
    return of(undefined);
  }

  override listOwnedSkills(): Observable<readonly OwnedSkill[]> {
    return of(this.skills);
  }

  override addOwnedSkill(name: string): Observable<OwnedSkill> {
    const skill: OwnedSkill = { name: name.trim().replace(/\s+/g, ' '), key: skillKey(name) };
    this.skills = [...this.skills.filter((known) => known.key !== skill.key), skill];
    return of(skill);
  }

  override removeOwnedSkill(name: string): Observable<void> {
    const key = skillKey(name);
    this.skills = this.skills.filter((skill) => skill.key !== key);
    return of(undefined);
  }

  private find(id: string): JobApplication | undefined {
    return this.jobs.find((job) => job.id === id);
  }

  private now(): string {
    return this.clock.now().toISOString();
  }

  private store(job: JobApplication): JobApplication {
    this.jobs = [...this.jobs.filter((known) => known.id !== job.id), job];
    return job;
  }

  private created(id: string, draft: JobDraft): JobApplication {
    const now = this.now();
    const { initialStatus: status, on } = draft;
    return {
      ...details(draft),
      id,
      status,
      statusChanges: [{ status, on }],
      createdAt: now,
      updatedAt: now,
    };
  }

  /** The API ignores the initial status and day of a job that already exists. */
  private edited(job: JobApplication, draft: JobDraft): JobApplication {
    const { id, status, statusChanges, createdAt } = job;
    return { ...details(draft), id, status, statusChanges, createdAt, updatedAt: this.now() };
  }
}

function details(
  draft: JobDraft,
): Omit<JobApplication, 'id' | 'status' | 'statusChanges' | 'createdAt' | 'updatedAt'> {
  const { title, company, source, workMode, requirements } = draft;
  return {
    title,
    company,
    source,
    workMode,
    notes: draft.notes ?? '',
    requirements,
    ...(draft.url ? { url: draft.url } : {}),
  };
}
