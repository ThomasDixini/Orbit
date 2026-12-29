import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject } from 'rxjs';
import { IdGenerator } from '../ids/id-generator';
import { SequentialIdGenerator } from '../ids/sequential-id-generator';
import { FakeJobsGateway, SAMPLE_JOBS, SAMPLE_OWNED_SKILLS } from './fake-jobs-gateway';
import { JobApplication, JobDraft } from './jobs';
import { JobsGateway } from './jobs-gateway';
import { JobsStore } from './jobs-store';

const NEW_JOB: JobDraft = {
  title: 'Data engineer',
  company: 'Hooli',
  source: 'referral',
  workMode: 'remote',
  requirements: [{ name: 'Python', level: 'required' }],
  initialStatus: 'saved',
  on: '2026-12-01',
};

function jobUpdatedAt(id: string, updatedAt: string): JobApplication {
  return { ...SAMPLE_JOBS[0], id, updatedAt };
}

/** Records reported errors instead of logging them. */
class RecordingErrorHandler extends ErrorHandler {
  readonly errors: unknown[] = [];

  override handleError(error: unknown): void {
    this.errors.push(error);
  }
}

/** Job lists that stay open until a test answers them, to play out overlapping loads. */
class ControlledListGateway extends FakeJobsGateway {
  readonly pendingLists: Subject<readonly JobApplication[]>[] = [];

  override list(): Observable<readonly JobApplication[]> {
    const reply = new Subject<readonly JobApplication[]>();
    this.pendingLists.push(reply);
    return reply;
  }
}

function createStore(gateway: JobsGateway = new FakeJobsGateway()): {
  store: JobsStore;
  errors: RecordingErrorHandler;
} {
  const errors = new RecordingErrorHandler();
  TestBed.configureTestingModule({
    providers: [
      JobsStore,
      { provide: JobsGateway, useValue: gateway },
      { provide: IdGenerator, useValue: new SequentialIdGenerator() },
      { provide: ErrorHandler, useValue: errors },
    ],
  });
  return { store: TestBed.inject(JobsStore), errors };
}

describe('JobsStore loading', () => {
  it('loads jobs, most recently updated first, and the owned skills', () => {
    const gateway = new FakeJobsGateway();
    gateway.jobsToServe = [...SAMPLE_JOBS].reverse();

    const { store } = createStore(gateway);

    expect(store.jobs().map((job) => job.id)).toEqual(SAMPLE_JOBS.map((job) => job.id));
    expect([...store.ownedSkillKeys()]).toEqual(SAMPLE_OWNED_SKILLS.map((skill) => skill.key));
    expect(store.isLoaded()).toBe(true);
  });

  it('orders jobs with the same update time by id', () => {
    const gateway = new FakeJobsGateway();
    gateway.jobsToServe = [
      jobUpdatedAt('b', '2026-11-01T10:00:00Z'),
      jobUpdatedAt('a', '2026-11-01T10:00:00Z'),
    ];

    const { store } = createStore(gateway);

    expect(store.jobs().map((job) => job.id)).toEqual(['a', 'b']);
  });

  it('reports a failed load and recovers on reload', () => {
    const gateway = new FakeJobsGateway();
    gateway.failure = new Error('list failed');
    const { store, errors } = createStore(gateway);
    expect(store.hasLoadFailed()).toBe(true);
    expect(store.isLoaded()).toBe(false);
    expect(errors.errors).toHaveLength(1);

    gateway.failure = undefined;
    store.reload();

    expect(store.hasLoadFailed()).toBe(false);
    expect(store.isLoaded()).toBe(true);
    expect(store.jobs()).toHaveLength(SAMPLE_JOBS.length);
  });

  it('drops a list answer overtaken by a newer load', () => {
    const gateway = new ControlledListGateway();
    const { store } = createStore(gateway);
    store.reload();

    gateway.pendingLists[1].next([SAMPLE_JOBS[1]]);
    gateway.pendingLists[1].complete();
    gateway.pendingLists[0].next(SAMPLE_JOBS);
    gateway.pendingLists[0].complete();

    expect(store.jobs().map((job) => job.id)).toEqual(['job-globex']);
  });

  it('ignores a failure overtaken by a newer load', () => {
    const gateway = new ControlledListGateway();
    const { store } = createStore(gateway);
    store.reload();

    gateway.pendingLists[0].error(new Error('late'));

    expect(store.hasLoadFailed()).toBe(false);
  });
});

describe('JobsStore saving', () => {
  it('saves a new job under a generated id and shows it at the top', () => {
    const gateway = new FakeJobsGateway();
    const { store } = createStore(gateway);

    store.save(NEW_JOB);

    expect(gateway.saved[0].id).toBeTruthy();
    expect(gateway.saved[0].draft).toEqual(NEW_JOB);
    expect(store.jobs()[0].id).toBe(gateway.saved[0].id);
    expect(store.jobs()).toHaveLength(SAMPLE_JOBS.length + 1);
  });

  it('replaces the job when saving under its id', () => {
    const { store } = createStore();

    store.save({ ...NEW_JOB, title: 'Renamed' }, 'job-acme');

    const matching = store.jobs().filter((job) => job.id === 'job-acme');
    expect(matching).toHaveLength(1);
    expect(matching[0].title).toBe('Renamed');
  });

  it('counts accepted saves', () => {
    const { store } = createStore();

    store.save(NEW_JOB);

    expect(store.savedCount()).toBe(1);
  });

  it('does not count a failed save and flags the failure', () => {
    const gateway = new FakeJobsGateway();
    const { store, errors } = createStore(gateway);
    gateway.failure = new Error('save failed');

    store.save(NEW_JOB);

    expect(store.savedCount()).toBe(0);
    expect(store.hasActionFailed()).toBe(true);
    expect(errors.errors).toHaveLength(1);
  });
});

describe('JobsStore moves', () => {
  it('moves a job and shows its new status', () => {
    const gateway = new FakeJobsGateway();
    const { store } = createStore(gateway);

    store.move('job-acme', 'interview', '2026-11-10');

    expect(gateway.moves).toEqual([{ id: 'job-acme', status: 'interview', on: '2026-11-10' }]);
    expect(store.jobs().find((job) => job.id === 'job-acme')?.status).toBe('interview');
  });

  it('takes back the latest move', () => {
    const gateway = new FakeJobsGateway();
    const { store } = createStore(gateway);

    store.undoMove('job-acme');

    expect(gateway.undone).toEqual(['job-acme']);
    expect(store.jobs().find((job) => job.id === 'job-acme')?.status).toBe('saved');
  });

  it('keeps the list and flags the failure when a move fails', () => {
    const gateway = new FakeJobsGateway();
    const { store } = createStore(gateway);
    gateway.failure = new Error('move failed');

    store.move('job-acme', 'offer', '2026-11-10');

    expect(store.hasActionFailed()).toBe(true);
    expect(store.jobs().find((job) => job.id === 'job-acme')?.status).toBe('applied');
  });

  it('clears the failure flag on the next action', () => {
    const gateway = new FakeJobsGateway();
    const { store } = createStore(gateway);
    gateway.failure = new Error('move failed');
    store.move('job-acme', 'offer', '2026-11-10');

    gateway.failure = undefined;
    store.move('job-acme', 'offer', '2026-11-10');

    expect(store.hasActionFailed()).toBe(false);
  });
});

describe('JobsStore removal', () => {
  it('removes a job once the API accepts it', () => {
    const gateway = new FakeJobsGateway();
    const { store } = createStore(gateway);

    store.remove('job-acme');

    expect(gateway.deleted).toEqual(['job-acme']);
    expect(store.jobs().map((job) => job.id)).not.toContain('job-acme');
  });

  it('keeps the job when the removal fails', () => {
    const gateway = new FakeJobsGateway();
    const { store } = createStore(gateway);
    gateway.failure = new Error('delete failed');

    store.remove('job-acme');

    expect(store.jobs()).toHaveLength(SAMPLE_JOBS.length);
  });
});

describe('JobsStore owned skills', () => {
  it('adds an owned skill under its key', () => {
    const gateway = new FakeJobsGateway();
    const { store } = createStore(gateway);

    store.setSkillOwned('  Docker ', true);

    expect(gateway.addedSkills).toEqual(['  Docker ']);
    expect(store.ownedSkillKeys().has('docker')).toBe(true);
  });

  it('does not duplicate a skill added twice', () => {
    const { store } = createStore();
    const before = store.ownedSkillKeys().size;

    store.setSkillOwned('c#', true);

    expect(store.ownedSkillKeys().size).toBe(before);
  });

  it('removes an owned skill by key', () => {
    const gateway = new FakeJobsGateway();
    const { store } = createStore(gateway);

    store.setSkillOwned(' C# ', false);

    expect(gateway.removedSkills).toEqual([' C# ']);
    expect(store.ownedSkillKeys().has('c#')).toBe(false);
  });

  it('keeps the skills when the change fails', () => {
    const gateway = new FakeJobsGateway();
    const { store } = createStore(gateway);
    gateway.failure = new Error('skill failed');

    store.setSkillOwned('c#', false);

    expect(store.ownedSkillKeys().has('c#')).toBe(true);
    expect(store.hasActionFailed()).toBe(true);
  });
});
