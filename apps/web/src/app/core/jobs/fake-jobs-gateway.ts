import { Observable, of, throwError } from 'rxjs';
import { JobApplication, JobDraft, JobStatus, OwnedSkill, skillKey } from './jobs';
import { JobsGateway } from './jobs-gateway';

const SAVED_AT = '2026-12-02T10:00:00+00:00';

/** Three jobs: one applied, one at the offer stage, one only saved; newest update first. */
export const SAMPLE_JOBS: readonly JobApplication[] = [
  {
    id: 'job-acme',
    title: 'Backend developer',
    company: 'Acme',
    source: 'linkedIn',
    workMode: 'onSite',
    url: 'https://acme.test/jobs/1',
    notes: '',
    requirements: [
      { name: 'C#', level: 'required' },
      { name: 'SQL', level: 'required' },
      { name: 'Docker', level: 'desired' },
    ],
    status: 'applied',
    statusChanges: [
      { status: 'saved', on: '2026-11-03' },
      { status: 'applied', on: '2026-11-05' },
    ],
    createdAt: '2026-11-03T10:00:00+00:00',
    updatedAt: '2026-11-05T10:00:00+00:00',
  },
  {
    id: 'job-globex',
    title: 'Full-stack developer',
    company: 'Globex',
    source: 'gupy',
    workMode: 'remote',
    notes: 'Referred by Ana.',
    requirements: [
      { name: 'TypeScript', level: 'required' },
      { name: 'C#', level: 'desired' },
    ],
    status: 'offer',
    statusChanges: [
      { status: 'applied', on: '2026-10-20' },
      { status: 'interview', on: '2026-10-28' },
      { status: 'offer', on: '2026-11-04' },
    ],
    createdAt: '2026-10-20T10:00:00+00:00',
    updatedAt: '2026-11-04T10:00:00+00:00',
  },
  {
    id: 'job-initech',
    title: 'Platform engineer',
    company: 'Initech',
    source: 'indeed',
    workMode: 'hybrid',
    notes: '',
    requirements: [{ name: 'Kubernetes', level: 'required' }],
    status: 'saved',
    statusChanges: [{ status: 'saved', on: '2026-11-01' }],
    createdAt: '2026-11-01T10:00:00+00:00',
    updatedAt: '2026-11-01T10:00:00+00:00',
  },
];

/** Skills the user owns in the sample data. */
export const SAMPLE_OWNED_SKILLS: readonly OwnedSkill[] = [
  { name: 'C#', key: 'c#' },
  { name: 'SQL', key: 'sql' },
];

/** Test double answering synchronously from memory; set `failure` to make the next calls fail. */
export class FakeJobsGateway extends JobsGateway {
  failure: Error | undefined;
  jobsToServe: readonly JobApplication[] = SAMPLE_JOBS;
  ownedSkillsToServe: readonly OwnedSkill[] = SAMPLE_OWNED_SKILLS;
  readonly saved: { id: string; draft: JobDraft }[] = [];
  readonly moves: { id: string; status: JobStatus; on: string }[] = [];
  readonly undone: string[] = [];
  readonly deleted: string[] = [];
  readonly addedSkills: string[] = [];
  readonly removedSkills: string[] = [];
  listCalls = 0;

  override list(): Observable<readonly JobApplication[]> {
    this.listCalls += 1;
    return this.answer(this.jobsToServe);
  }

  override save(id: string, draft: JobDraft): Observable<JobApplication> {
    this.saved.push({ id, draft });
    const known = this.find(id);
    return this.answer(known ? withDetails(known, draft) : newJob(id, draft));
  }

  override move(id: string, status: JobStatus, on: string): Observable<JobApplication> {
    this.moves.push({ id, status, on });
    const known = this.find(id) ?? newJob(id, blankDraft(status, on));
    const statusChanges = [...known.statusChanges, { status, on }];
    return this.answer({ ...known, status, statusChanges });
  }

  override undoMove(id: string): Observable<JobApplication> {
    this.undone.push(id);
    const known = this.find(id) ?? newJob(id, blankDraft('saved', '2026-11-01'));
    const statusChanges = known.statusChanges.slice(0, -1);
    const status = statusChanges[statusChanges.length - 1]?.status ?? known.status;
    return this.answer({ ...known, status, statusChanges });
  }

  override delete(id: string): Observable<void> {
    this.deleted.push(id);
    return this.answer(undefined);
  }

  override listOwnedSkills(): Observable<readonly OwnedSkill[]> {
    return this.answer(this.ownedSkillsToServe);
  }

  override addOwnedSkill(name: string): Observable<OwnedSkill> {
    this.addedSkills.push(name);
    return this.answer({ name: name.trim().replace(/\s+/g, ' '), key: skillKey(name) });
  }

  override removeOwnedSkill(name: string): Observable<void> {
    this.removedSkills.push(name);
    return this.answer(undefined);
  }

  private find(id: string): JobApplication | undefined {
    return this.jobsToServe.find((job) => job.id === id);
  }

  private answer<TValue>(value: TValue): Observable<TValue> {
    return this.failure === undefined ? of(value) : throwError(() => this.failure);
  }
}

function blankDraft(status: JobStatus, on: string): JobDraft {
  return {
    title: 'Job',
    company: 'Company',
    source: 'other',
    workMode: 'remote',
    requirements: [],
    initialStatus: status,
    on,
  };
}

function newJob(id: string, draft: JobDraft): JobApplication {
  const status = draft.initialStatus;
  return {
    ...withDetails(SAMPLE_JOBS[0], draft),
    id,
    status,
    statusChanges: [{ status, on: draft.on }],
    createdAt: SAVED_AT,
    updatedAt: SAVED_AT,
  };
}

/** Applies the editable details; the API ignores the initial status and day for known jobs. */
function withDetails(job: JobApplication, draft: JobDraft): JobApplication {
  const { title, company, source, workMode, requirements } = draft;
  return {
    id: job.id,
    title,
    company,
    source,
    workMode,
    notes: draft.notes ?? '',
    requirements,
    status: job.status,
    statusChanges: job.statusChanges,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    ...(draft.url ? { url: draft.url } : {}),
  };
}
