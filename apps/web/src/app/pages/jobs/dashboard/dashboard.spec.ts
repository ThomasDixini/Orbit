import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../app.routes';
import { fakeSession } from '../../../core/auth/fake-auth-gateway';
import { SessionStore } from '../../../core/auth/session-store';
import { provideFakeBackupGateway } from '../../../core/backups/fake-backup-gateway';
import { provideFakeAccessTokensGateway } from '../../../core/access-tokens/fake-access-tokens-gateway';
import { Clock } from '../../../core/calendar/clock';
import { FixedClock } from '../../../core/calendar/fixed-clock';
import { IdGenerator } from '../../../core/ids/id-generator';
import { SequentialIdGenerator } from '../../../core/ids/sequential-id-generator';
import { FakeJobsGateway, SAMPLE_JOBS } from '../../../core/jobs/fake-jobs-gateway';
import { JobsGateway } from '../../../core/jobs/jobs-gateway';
import { JobApplication, JobRequirement } from '../../../core/jobs/jobs';
import { FakeNotesGateway, SAMPLE_NOTES } from '../../../core/routines/fake-notes-gateway';
import { NotesGateway } from '../../../core/routines/notes-gateway';
import { spacedText } from './spaced-text.testing';

interface Opened {
  readonly element: HTMLElement;
  readonly gateway: FakeJobsGateway;
  readonly notes: FakeNotesGateway;
}

async function openDashboard(
  prepare: (gateway: FakeJobsGateway, notes: FakeNotesGateway) => void = () => undefined,
  locale = 'en-US',
): Promise<Opened> {
  const gateway = new FakeJobsGateway();
  const notes = new FakeNotesGateway();
  prepare(gateway, notes);
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      provideFakeBackupGateway(),
      provideFakeAccessTokensGateway(),
      { provide: LOCALE_ID, useValue: locale },
      { provide: Clock, useValue: new FixedClock(new Date(2026, 10, 12, 10, 0)) },
      { provide: IdGenerator, useClass: SequentialIdGenerator },
      { provide: JobsGateway, useValue: gateway },
      { provide: NotesGateway, useValue: notes },
    ],
  });
  TestBed.inject(SessionStore).start(fakeSession(), false);
  const harness = await RouterTestingHarness.create('/jobs');
  harness.detectChanges();
  return { element: harness.routeNativeElement as HTMLElement, gateway, notes };
}

function texts(element: HTMLElement, selector: string): string[] {
  return [...element.querySelectorAll(selector)].map(spacedText);
}

function clickText(element: HTMLElement, label: string): void {
  const buttons = [...element.querySelectorAll<HTMLButtonElement>('button')];
  buttons
    .find((candidate) => candidate.textContent!.replace(/\s+/g, ' ').trim() === label)!
    .click();
  TestBed.tick();
}

function type(element: HTMLElement, selector: string, value: string): void {
  const field = element.querySelector<HTMLInputElement>(selector)!;
  field.value = value;
  field.dispatchEvent(new Event('input'));
  TestBed.tick();
}

function submit(element: HTMLElement, selector: string): void {
  element
    .querySelector<HTMLFormElement>(selector)!
    .dispatchEvent(new SubmitEvent('submit', { cancelable: true }));
  TestBed.tick();
}

function jobWith(id: string, requirements: readonly JobRequirement[]): JobApplication {
  return { ...SAMPLE_JOBS[0], id, requirements };
}

function manySkills(count: number): readonly JobRequirement[] {
  return Array.from({ length: count }, (_, index) => ({
    name: `Skill ${String(index).padStart(2, '0')}`,
    level: 'required',
  }));
}

function jobWithMoves(id: string, moveCount: number): JobApplication {
  const statusChanges = Array.from({ length: moveCount }, (_, index) => ({
    status: 'applied' as const,
    on: `2026-11-${String(index + 1).padStart(2, '0')}`,
  }));
  return { ...SAMPLE_JOBS[0], id, statusChanges };
}

describe('Dashboard page', () => {
  it('shows the heading with the day the search started and the jobs mapped', async () => {
    const { element } = await openDashboard();

    expect(element.querySelector('h1')?.textContent?.trim()).toBe('Your search in numbers');
    expect(element.querySelector('.description')?.textContent?.trim()).toBe(
      'Since October 20 · 3 jobs mapped',
    );
  });

  it('writes the heading and the day in Portuguese', async () => {
    const { element } = await openDashboard(() => undefined, 'pt-BR');

    expect(element.querySelector('h1')?.textContent?.trim()).toBe('Sua busca em números');
    expect(element.querySelector('.description')?.textContent?.trim()).toBe(
      'Desde 20 de outubro · 3 vagas mapeadas',
    );
  });

  it('shows the four tiles', async () => {
    const { element } = await openDashboard();

    expect(texts(element, 'app-stat-tiles .tile')).toEqual([
      'Applications sent 2 1 saved to apply',
      'In progress 0 In review or interview',
      'Response rate 50% 1 of 2 responded',
      'Interviews 1 50% of applications',
    ]);
  });

  it('shows the funnel rows', async () => {
    const { element } = await openDashboard();

    expect(texts(element, 'app-funnel-card .step-text')).toEqual([
      'Sent 2 · 100%',
      'Responded 1 · 50%',
      'Reached interview 1 · 50%',
      'Offer 1 · 50%',
    ]);
  });

  it('names the site with most answers', async () => {
    const { element } = await openDashboard();

    expect(texts(element, 'app-funnel-card .best')).toEqual([
      'Gupy is the site with most answers so far: 100% of the applications sent there.',
    ]);
  });

  it('leaves the best site out while nobody answered', async () => {
    const { element } = await openDashboard((gateway) => {
      gateway.jobsToServe = [SAMPLE_JOBS[0]];
    });

    expect(element.querySelector('app-funnel-card .best')).toBeNull();
  });

  it('lists at most nine skills', async () => {
    const { element } = await openDashboard((gateway) => {
      gateway.jobsToServe = [jobWith('many', manySkills(12))];
    });

    expect(element.querySelectorAll('app-skills-card .skill')).toHaveLength(9);
  });

  it('marks the skills the user has', async () => {
    const { element } = await openDashboard();

    const owned = [...element.querySelectorAll('app-skills-card .skill.owned')].map((skill) =>
      skill.querySelector('span span')!.textContent!.replace(/\s+/g, ' ').trim(),
    );

    expect(owned).toEqual(['C# (You have)', 'SQL (You have)']);
    expect(element.querySelectorAll('app-skills-card .skill.missing')).toHaveLength(3);
  });

  it('suggests the top missing skills', async () => {
    const { element } = await openDashboard();

    expect(texts(element, 'app-missing-skills .chip')).toEqual([
      'Kubernetes · 1 job',
      'TypeScript · 1 job',
      'Docker · 1 job',
    ]);
  });

  it('shows a row per site that has jobs', async () => {
    const { element } = await openDashboard();

    expect(texts(element, 'app-sources-card tbody tr')).toEqual([
      'LinkedIn 1 0%',
      'Gupy 1 100%',
      'Indeed 1 —',
    ]);
  });

  it('lists the latest moves, newest first', async () => {
    const { element } = await openDashboard();

    expect(texts(element, 'app-recent-moves-card .row .title')).toEqual([
      'Backend developer',
      'Full-stack developer',
      'Backend developer',
      'Platform engineer',
      'Full-stack developer',
      'Full-stack developer',
    ]);
  });

  it('lists at most six moves', async () => {
    const { element } = await openDashboard((gateway) => {
      gateway.jobsToServe = [jobWithMoves('a', 5), jobWithMoves('b', 5)];
    });

    expect(element.querySelectorAll('app-recent-moves-card .row')).toHaveLength(6);
  });

  it('shows the offers card with the companies', async () => {
    const { element } = await openDashboard();

    expect(
      texts(element, 'app-offers-card .card-title, app-offers-card .count, app-offers-card li'),
    ).toEqual(['Offers', '1', 'Globex']);
  });

  it('hides the offers card when there are no offers', async () => {
    const { element } = await openDashboard((gateway) => {
      gateway.jobsToServe = [SAMPLE_JOBS[0]];
    });

    expect(element.querySelector('app-offers-card section')).toBeNull();
  });

  it('explains an empty search and keeps the New job button', async () => {
    const { element } = await openDashboard((gateway) => {
      gateway.jobsToServe = [];
    });

    expect(element.textContent).toContain('No jobs yet. Add the first job you are applying to.');
    expect(element.querySelector('app-stat-tiles')).toBeNull();
    expect(element.querySelector('.description')).toBeNull();
    expect(texts(element, 'button')).toContain('New job');
  });

  it('shows no numbers nor the empty note when the jobs did not load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { element } = await openDashboard((gateway) => {
      gateway.failure = new Error('offline');
    });

    expect(element.querySelector('app-stat-tiles')).toBeNull();
    expect(element.textContent).not.toContain('No jobs yet.');
  });

  it('offers to try again when the load fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { element, gateway } = await openDashboard((fake) => {
      fake.failure = new Error('offline');
    });
    expect(element.textContent).toContain('Could not load the jobs.');

    gateway.failure = undefined;
    clickText(element, 'Try again');

    expect(gateway.listCalls).toBe(2);
    expect(element.querySelector('app-stat-tiles')).not.toBeNull();
  });

  it('opens the form from New job and saves a job through the gateway', async () => {
    const { element, gateway } = await openDashboard();
    clickText(element, 'New job');
    type(element, 'input[name="title"]', 'Data engineer');
    type(element, 'input[name="company"]', 'Hooli');

    submit(element, 'app-job-form form');

    expect(gateway.saved).toHaveLength(1);
    expect(gateway.saved[0].draft).toMatchObject({
      title: 'Data engineer',
      company: 'Hooli',
      initialStatus: 'saved',
      on: '2026-11-12',
    });
    expect(element.querySelector('app-job-form')).toBeNull();
  });

  it('keeps the form open with an alert when the save fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { element, gateway } = await openDashboard();
    clickText(element, 'New job');
    type(element, 'input[name="title"]', 'Data engineer');
    type(element, 'input[name="company"]', 'Hooli');
    gateway.failure = new Error('offline');

    submit(element, 'app-job-form form');

    expect(element.querySelector('app-job-form')).not.toBeNull();
    expect(element.querySelector('[role="alert"]')?.textContent?.trim()).toBe(
      'Could not save the job.',
    );
  });

  it('turns the missing skills into study goals in Routines', async () => {
    const { element, notes } = await openDashboard();

    clickText(element, 'Turn into study goals in Routines');

    expect(notes.saved.map((saved) => saved.draft)).toEqual([
      { kind: 'goal', title: 'Study Kubernetes', body: 'Asked by 1 of the jobs you mapped.' },
      { kind: 'goal', title: 'Study TypeScript', body: 'Asked by 1 of the jobs you mapped.' },
      { kind: 'goal', title: 'Study Docker', body: 'Asked by 1 of the jobs you mapped.' },
    ]);
  });

  it('skips a skill that already has an open goal', async () => {
    const { element, notes } = await openDashboard((_, fakeNotes) => {
      fakeNotes.notesToServe = [{ ...SAMPLE_NOTES[0], title: 'Study Docker' }];
    });

    clickText(element, 'Turn into study goals in Routines');

    expect(notes.saved.map((saved) => saved.draft.title)).toEqual([
      'Study Kubernetes',
      'Study TypeScript',
    ]);
  });

  it('links to the notes once the goals were created', async () => {
    const { element } = await openDashboard();

    clickText(element, 'Turn into study goals in Routines');

    const link = element.querySelector<HTMLAnchorElement>('app-missing-skills .notice a')!;
    expect(link.textContent?.trim()).toBe('Study goals created in Routines → Notes.');
    expect(link.getAttribute('href')).toBe('/routines/notes');
  });

  it('shows no success notice when the goals cannot be created', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { element, notes } = await openDashboard();
    notes.failure = new Error('offline');

    clickText(element, 'Turn into study goals in Routines');

    expect(element.querySelector('app-missing-skills .notice')).toBeNull();
    expect(element.querySelector<HTMLButtonElement>('app-missing-skills button')!.disabled).toBe(
      false,
    );
  });
});
