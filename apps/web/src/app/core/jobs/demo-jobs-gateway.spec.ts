import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { Clock } from '../calendar/clock';
import { isoDate } from '../calendar/date-label';
import { buildDashboardView } from './dashboard-view';
import { DemoJobsGateway } from './demo-jobs-gateway';
import { JobApplication, JobDraft, JobStatus } from './jobs';
import { missingSkills } from './skill-demand';

const NOW = new Date(Date.UTC(2026, 10, 13, 12, 0));

/** A clock the test moves forward by hand. */
class SteppingClock extends Clock {
  constructor(private moment: Date) {
    super();
  }

  advanceDays(days: number): void {
    this.moment = new Date(this.moment.getTime() + days * 86_400_000);
  }

  override now(): Date {
    return new Date(this.moment);
  }
}

const DRAFT: JobDraft = {
  title: 'Backend developer',
  company: 'Acme',
  source: 'gupy',
  workMode: 'remote',
  url: 'https://acme.test/1',
  notes: 'Hi',
  requirements: [{ name: 'C#', level: 'required' }],
  initialStatus: 'saved',
  on: '2026-11-10',
};

let clock: SteppingClock;

function setup(): DemoJobsGateway {
  TestBed.configureTestingModule({
    providers: [{ provide: Clock, useValue: clock }, DemoJobsGateway],
  });
  return TestBed.inject(DemoJobsGateway);
}

async function failureOf(request: Promise<unknown>): Promise<string> {
  try {
    await request;
  } catch (error) {
    return (error as Error).message;
  }
  return 'no failure';
}

const FORWARD: readonly JobStatus[] = ['saved', 'applied', 'inReview', 'interview', 'offer'];

function daysBetween(earlier: string, later: string): number {
  return Math.round((Date.parse(later) - Date.parse(earlier)) / 86_400_000);
}

/** A history starts at saved or applied, moves forward (or to rejected after applying) and never goes back in time. */
function expectValidHistory(job: JobApplication): void {
  const changes = job.statusChanges;
  const first = changes[0];
  const last = changes[changes.length - 1];
  const today = isoDate(NOW);
  expect(['saved', 'applied'], job.id).toContain(first.status);
  expect(job.status, job.id).toBe(last.status);
  expect(last.on <= today, job.id).toBe(true);
  expect(daysBetween(first.on, today), job.id).toBeGreaterThanOrEqual(5);
  expect(daysBetween(first.on, today), job.id).toBeLessThanOrEqual(30);
  expect(isoDate(new Date(job.createdAt)), job.id).toBe(first.on);
  expect(isoDate(new Date(job.updatedAt)), job.id).toBe(last.on);
  changes.slice(1).forEach((change, index) => {
    const previous = changes[index];
    expect(change.on >= previous.on, job.id).toBe(true);
    expectValidStep(job.id, previous.status, change.status);
  });
}

function expectValidStep(id: string, from: JobStatus, to: JobStatus): void {
  if (to === 'rejected') {
    expect(['applied', 'inReview', 'interview'], id).toContain(from);
    return;
  }
  expect(FORWARD.indexOf(to), id).toBeGreaterThan(FORWARD.indexOf(from));
}

describe('demo jobs gateway', () => {
  beforeEach(() => {
    clock = new SteppingClock(NOW);
  });

  it('starts with 14 jobs, the most recently updated first', async () => {
    const gateway = setup();

    const jobs = await firstValueFrom(gateway.list());

    expect(jobs).toHaveLength(14);
    expect(jobs[0].id).toBe('demo-job-quanta-junior');
    const updates = jobs.map((job) => job.updatedAt);
    expect(updates).toEqual([...updates].sort().reverse());
  });

  it('gives every job a valid status history dated from the clock', async () => {
    const gateway = setup();

    const jobs = await firstValueFrom(gateway.list());

    for (const job of jobs) expectValidHistory(job);
  });

  it('starts with the 7 skills the user owns', async () => {
    const gateway = setup();

    const skills = await firstValueFrom(gateway.listOwnedSkills());

    expect(skills.map((skill) => skill.name)).toEqual([
      'C#',
      '.NET',
      'SQL Server',
      'Git',
      'REST APIs',
      'Entity Framework',
      'Scrum',
    ]);
  });

  it('shows the Dashboard numbers of the design', async () => {
    const gateway = setup();
    const jobs = await firstValueFrom(gateway.list());
    const owned = await firstValueFrom(gateway.listOwnedSkills());

    const view = buildDashboardView(jobs, new Set(owned.map((skill) => skill.key)));

    expect(view.summary.applied).toBe(13);
    expect(view.summary.savedToApply).toBe(1);
    expect(view.offers).toEqual({ count: 1, companies: ['Kora Systems'] });
    // 9 of the 13 applied jobs got an answer (3 in review, 2 interviews, 1 offer, 3 rejections).
    expect(view.summary.responded).toBe(9);
    expect(view.funnel[1].percent).toBe(69);
  });

  it('makes Docker the skill the user lacks most', async () => {
    const gateway = setup();
    const jobs = await firstValueFrom(gateway.list());
    const owned = await firstValueFrom(gateway.listOwnedSkills());

    const missing = missingSkills(jobs, new Set(owned.map((skill) => skill.key)));

    expect(missing[0].name).toBe('Docker');
  });

  it('creates a job whose history starts with the initial status on its day', async () => {
    const gateway = setup();

    const job = await firstValueFrom(gateway.save('j1', DRAFT));

    expect(job).toEqual({
      id: 'j1',
      title: 'Backend developer',
      company: 'Acme',
      source: 'gupy',
      workMode: 'remote',
      url: 'https://acme.test/1',
      notes: 'Hi',
      requirements: [{ name: 'C#', level: 'required' }],
      status: 'saved',
      statusChanges: [{ status: 'saved', on: '2026-11-10' }],
      createdAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
    });
  });

  it('edits the details of a known job and ignores the initial status and day', async () => {
    const gateway = setup();
    await firstValueFrom(gateway.save('j1', DRAFT));

    const withoutLink: JobDraft = {
      ...DRAFT,
      url: undefined,
      title: 'Dev',
      initialStatus: 'offer',
      on: '2026-11-12',
    };
    const edited = await firstValueFrom(gateway.save('j1', withoutLink));

    expect(edited.title).toBe('Dev');
    expect(edited.url).toBeUndefined();
    expect(edited.status).toBe('saved');
    expect(edited.statusChanges).toEqual([{ status: 'saved', on: '2026-11-10' }]);
  });

  it('keeps the creation time of an edited job and moves its update time', async () => {
    const gateway = setup();
    const created = await firstValueFrom(gateway.save('j1', DRAFT));
    clock.advanceDays(1);

    const edited = await firstValueFrom(gateway.save('j1', { ...DRAFT, title: 'Dev' }));

    expect(edited.createdAt).toBe(created.createdAt);
    expect(edited.updatedAt).toBe('2026-11-14T12:00:00.000Z');
  });

  it('lists the most recently updated job first', async () => {
    const gateway = setup();
    await firstValueFrom(gateway.save('a', DRAFT));
    clock.advanceDays(1);
    await firstValueFrom(gateway.save('b', DRAFT));

    const jobs = await firstValueFrom(gateway.list());

    expect(jobs.slice(0, 2).map((job) => job.id)).toEqual(['b', 'a']);
  });

  it('appends a move to the history and takes the new status', async () => {
    const gateway = setup();
    await firstValueFrom(gateway.save('j1', DRAFT));

    const moved = await firstValueFrom(gateway.move('j1', 'applied', '2026-11-11'));

    expect(moved.status).toBe('applied');
    expect(moved.statusChanges).toEqual([
      { status: 'saved', on: '2026-11-10' },
      { status: 'applied', on: '2026-11-11' },
    ]);
  });

  it('treats the same move twice as a no-op', async () => {
    const gateway = setup();
    await firstValueFrom(gateway.save('j1', DRAFT));
    await firstValueFrom(gateway.move('j1', 'applied', '2026-11-11'));

    const again = await firstValueFrom(gateway.move('j1', 'applied', '2026-11-11'));

    expect(again.statusChanges).toHaveLength(2);
  });

  it('refuses a move to a day before the last change', async () => {
    const gateway = setup();
    await firstValueFrom(gateway.save('j1', DRAFT));

    const message = await failureOf(firstValueFrom(gateway.move('j1', 'applied', '2026-11-01')));

    expect(message).toContain('2026-11-10 or later');
  });

  it('refuses to move an unknown job', async () => {
    const gateway = setup();

    const message = await failureOf(firstValueFrom(gateway.move('ghost', 'applied', '2026-11-11')));

    expect(message).toContain('Unknown job "ghost"');
  });

  it('undoes the last move and returns to the previous status', async () => {
    const gateway = setup();
    await firstValueFrom(gateway.save('j1', DRAFT));
    await firstValueFrom(gateway.move('j1', 'applied', '2026-11-11'));

    const undone = await firstValueFrom(gateway.undoMove('j1'));

    expect(undone.status).toBe('saved');
    expect(undone.statusChanges).toEqual([{ status: 'saved', on: '2026-11-10' }]);
  });

  it('refuses to undo the last remaining change', async () => {
    const gateway = setup();
    await firstValueFrom(gateway.save('j1', DRAFT));

    const message = await failureOf(firstValueFrom(gateway.undoMove('j1')));

    expect(message).toContain('at least 2 status changes');
  });

  it('deletes a job', async () => {
    const gateway = setup();
    await firstValueFrom(gateway.save('j1', DRAFT));

    await firstValueFrom(gateway.delete('j1'));

    const jobs = await firstValueFrom(gateway.list());
    expect(jobs).toHaveLength(14);
    expect(jobs.some((job) => job.id === 'j1')).toBe(false);
  });

  it('adds an owned skill with a tidy name and its key', async () => {
    const gateway = setup();

    const skill = await firstValueFrom(gateway.addOwnedSkill('  Node   JS '));

    expect(skill).toEqual({ name: 'Node JS', key: 'node js' });
  });

  it('upserts an owned skill by key, keeping the newest name', async () => {
    const gateway = setup();
    await firstValueFrom(gateway.addOwnedSkill('docker'));

    await firstValueFrom(gateway.addOwnedSkill(' Docker '));

    const skills = await firstValueFrom(gateway.listOwnedSkills());
    expect(skills.filter((skill) => skill.key === 'docker')).toEqual([
      { name: 'Docker', key: 'docker' },
    ]);
    expect(skills).toHaveLength(8);
  });

  it('removes an owned skill found by its key', async () => {
    const gateway = setup();
    await firstValueFrom(gateway.removeOwnedSkill(' c# '));

    const skills = await firstValueFrom(gateway.listOwnedSkills());
    expect(skills.some((skill) => skill.key === 'c#')).toBe(false);
    expect(skills).toHaveLength(6);
  });
});
