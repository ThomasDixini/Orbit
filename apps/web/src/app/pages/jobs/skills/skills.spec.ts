import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../app.routes';
import { fakeSession } from '../../../core/auth/fake-auth-gateway';
import { SessionStore } from '../../../core/auth/session-store';
import { provideFakeBackupGateway } from '../../../core/backups/fake-backup-gateway';
import { provideFakeAccessTokensGateway } from '../../../core/access-tokens/fake-access-tokens-gateway';
import { Clock } from '../../../core/calendar/clock';
import {
  FakeJobPostingsGateway,
  postingFor,
  provideFakeJobPostingsGateway,
} from '../../../core/jobs/fake-job-postings-gateway';
import { FakeJobsGateway } from '../../../core/jobs/fake-jobs-gateway';
import { JobsGateway } from '../../../core/jobs/jobs-gateway';
import { FakeNotesGateway } from '../../../core/routines/fake-notes-gateway';
import { NotesGateway } from '../../../core/routines/notes-gateway';
import { spacedText } from '../dashboard/spaced-text.testing';

interface Opened {
  readonly element: HTMLElement;
  readonly gateway: FakeJobsGateway;
  readonly notes: FakeNotesGateway;
  readonly postings: FakeJobPostingsGateway;
}

/** Today is 9 December 2026, so the last 30 days start on 10 November. */
class FixedClock extends Clock {
  override now(): Date {
    return new Date(2026, 11, 9, 10, 0);
  }
}

async function openSkills(
  prepare: (
    gateway: FakeJobsGateway,
    notes: FakeNotesGateway,
    postings: FakeJobPostingsGateway,
  ) => void = () => undefined,
): Promise<Opened> {
  const gateway = new FakeJobsGateway();
  const notes = new FakeNotesGateway();
  const postings = new FakeJobPostingsGateway();
  prepare(gateway, notes, postings);
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      provideFakeBackupGateway(),
      provideFakeAccessTokensGateway(),
      { provide: JobsGateway, useValue: gateway },
      { provide: NotesGateway, useValue: notes },
      { provide: Clock, useValue: new FixedClock() },
      provideFakeJobPostingsGateway(postings),
    ],
  });
  TestBed.inject(SessionStore).start(fakeSession(), false);
  const harness = await RouterTestingHarness.create('/jobs/skills');
  harness.detectChanges();
  return { element: harness.routeNativeElement as HTMLElement, gateway, notes, postings };
}

function texts(element: HTMLElement, selector: string): string[] {
  return [...element.querySelectorAll(selector)].map(spacedText);
}

function clickText(element: HTMLElement, label: string): void {
  [...element.querySelectorAll<HTMLButtonElement>('button')]
    .find((candidate) => candidate.textContent!.replace(/\s+/g, ' ').trim() === label)!
    .click();
  TestBed.tick();
}

function skillNames(element: HTMLElement): string[] {
  return texts(element, 'app-skill-ranking tbody th');
}

describe('Skills page', () => {
  it('shows the heading and the description', async () => {
    const { element } = await openSkills();

    expect(element.querySelector('h1')?.textContent?.trim()).toBe('What the market is asking for');
    expect(element.querySelector('.description')?.textContent?.trim()).toContain(
      'The requirements of all the jobs you mapped',
    );
  });

  it('shows the coverage tiles and the ranking of every skill', async () => {
    const { element } = await openSkills();

    expect(texts(element, 'app-coverage-tiles .tile')).toEqual([
      'Your average coverage 33% of the required skills, per job',
      'Jobs you meet 100% 1 of 3 jobs considered',
      'Distinct skills asked 5 you have 2 of them',
      'Biggest gap Kubernetes asked in 1 of 3 jobs',
    ]);
    expect(skillNames(element)).toEqual(['C#', 'Kubernetes', 'SQL', 'TypeScript', 'Docker']);
  });

  it('lists the study priorities and the pairs', async () => {
    const { element } = await openSkills();

    expect(texts(element, 'app-study-priorities .name')).toEqual([
      'Kubernetes',
      'TypeScript',
      'Docker',
    ]);
    expect(texts(element, 'app-skill-pairs .row')[0]).toBe('C# + Docker 1 job');
  });

  it('counts only the jobs where the user advanced', async () => {
    const { element } = await openSkills();

    clickText(element, 'Only where I advanced');

    expect(texts(element, 'app-coverage-tiles .tile')[1]).toBe(
      'Jobs you meet 100% 0 of 1 job considered',
    );
    expect(skillNames(element)).toEqual(['TypeScript', 'C#']);
  });

  it('counts only the jobs of the chosen site', async () => {
    const { element } = await openSkills();

    clickText(element, 'Indeed');

    expect(skillNames(element)).toEqual(['Kubernetes']);
  });

  it('shows no site chip with counts', async () => {
    const { element } = await openSkills();

    expect(texts(element, 'app-skills-filters button')).toEqual([
      'All jobs',
      'Only where I advanced',
      'All sites',
      'LinkedIn',
      'Gupy',
      'Indeed',
    ]);
  });

  it('says no job matches when the filters leave nothing, keeping the filters', async () => {
    const { element } = await openSkills();

    clickText(element, 'Only where I advanced');
    clickText(element, 'Indeed');

    expect(element.querySelector('.empty')?.textContent?.trim()).toBe(
      'No job matches these filters.',
    );
    expect(element.querySelector('app-coverage-tiles')).toBeNull();
    expect(element.querySelector('app-skill-ranking')).toBeNull();
    expect(element.querySelector('app-skills-filters')).not.toBeNull();
  });

  it('marks a skill as owned through the gateway and flips the row after the answer', async () => {
    const { element, gateway } = await openSkills();
    const toggle = (): HTMLButtonElement =>
      element
        .querySelectorAll<HTMLButtonElement>('app-skill-ranking tbody tr')[1]
        .querySelector('.toggle')!;
    expect(toggle().getAttribute('aria-pressed')).toBe('false');

    toggle().click();
    TestBed.tick();

    expect(gateway.addedSkills).toEqual(['Kubernetes']);
    expect(toggle().getAttribute('aria-pressed')).toBe('true');
    expect(toggle().textContent?.trim()).toBe('I have it');
  });

  it('drops a skill the user no longer has', async () => {
    const { element, gateway } = await openSkills();

    element.querySelector<HTMLButtonElement>('app-skill-ranking .toggle')!.click();
    TestBed.tick();

    expect(gateway.removedSkills).toEqual(['C#']);
    expect(element.querySelector('app-skill-ranking .toggle')!.getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  it('keeps the row and warns when the skill cannot be updated', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { element, gateway } = await openSkills();
    gateway.failure = new Error('offline');

    clickText(element, "I don't have it");

    expect(element.querySelector('[role="alert"]')?.textContent?.trim()).toBe(
      'Could not update your skills.',
    );
  });

  it('turns the priorities into study goals in Routines', async () => {
    const { element, notes } = await openSkills();

    clickText(element, 'Create study goals in Routines');

    expect(notes.saved.map((saved) => saved.draft.title)).toEqual([
      'Study Kubernetes',
      'Study TypeScript',
      'Study Docker',
    ]);
    expect(element.querySelector('app-study-priorities .notice a')?.getAttribute('href')).toBe(
      '/routines/notes',
    );
  });

  it('says the user has every skill when nothing is missing', async () => {
    const { element } = await openSkills((gateway) => {
      gateway.ownedSkillsToServe = [
        { name: 'C#', key: 'c#' },
        { name: 'SQL', key: 'sql' },
        { name: 'Docker', key: 'docker' },
        { name: 'TypeScript', key: 'typescript' },
        { name: 'Kubernetes', key: 'kubernetes' },
      ];
    });

    expect(element.querySelector('app-study-priorities')?.textContent?.trim()).toBe(
      'You have every skill the jobs ask for.',
    );
    expect(texts(element, 'app-coverage-tiles .tile')[3]).toBe(
      'Biggest gap — You have every skill asked',
    );
  });

  it('offers to try again when the load fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { element, gateway } = await openSkills((fake) => {
      fake.failure = new Error('offline');
    });
    expect(element.textContent).toContain('Could not load the jobs.');
    expect(element.querySelector('app-coverage-tiles')).toBeNull();

    gateway.failure = undefined;
    clickText(element, 'Try again');

    expect(element.querySelector('app-coverage-tiles')).not.toBeNull();
  });

  it('explains an empty search', async () => {
    const { element } = await openSkills((gateway) => {
      gateway.jobsToServe = [];
    });

    expect(element.textContent).toContain('No jobs yet. Add the first job you are applying to.');
    expect(element.querySelector('app-skills-filters')).toBeNull();
  });
});

describe('Skills page on the market', () => {
  it('asks for no posting until the market is chosen', async () => {
    const { postings } = await openSkills();

    expect(postings.askedSince).toEqual([]);
  });

  it('adds up the postings of the last 30 days when the market is chosen', async () => {
    const { element, postings } = await openSkills();

    clickText(element, 'Market');

    expect(postings.askedSince).toEqual(['2026-11-10']);
    expect(element.querySelector('.sample')?.textContent?.trim()).toBe(
      'Based on 3 jobs seen on the market.',
    );
    expect(skillNames(element)).toEqual(['Azure', 'C#', 'AWS', 'Docker', 'English']);
    expect(element.querySelector('app-skills-filters')).toBeNull();
    expect(element.querySelector('.description')?.textContent?.trim()).toContain(
      'the jobs the OpenBot scout saw on the market',
    );
  });

  it('counts only the jobs abroad', async () => {
    const { element } = await openSkills();
    clickText(element, 'Market');

    clickText(element, 'Abroad');

    expect(skillNames(element)).toEqual(['AWS', 'C#', 'English']);
  });

  it('counts only the jobs in Brazil', async () => {
    const { element } = await openSkills();
    clickText(element, 'Market');

    clickText(element, 'Brazil');

    expect(skillNames(element)).toEqual(['Azure', 'C#', 'Docker']);
  });

  it('loads a longer period when it is chosen', async () => {
    const { element, postings } = await openSkills();
    clickText(element, 'Market');

    clickText(element, 'Last 90 days');

    expect(postings.askedSince).toEqual(['2026-11-10', '2026-09-11']);
  });

  it('counts a job posted on two sites once', async () => {
    const { element } = await openSkills((_jobs, _notes, postings) => {
      postings.postings = [
        postingFor({ id: 'li-1', duplicateKey: 'acme|dev', seenOn: '2026-12-05' }),
        postingFor({ id: 'gh-1', duplicateKey: 'acme|dev', seenOn: '2026-12-04' }),
      ];
    });

    clickText(element, 'Market');

    expect(element.querySelector('.sample')?.textContent?.trim()).toBe(
      'Based on 1 job seen on the market.',
    );
  });

  it('says nothing was seen when the period has no posting', async () => {
    const { element } = await openSkills((_jobs, _notes, postings) => {
      postings.postings = [];
    });

    clickText(element, 'Market');

    expect(element.querySelector('.empty')?.textContent?.trim()).toBe(
      'No job seen on the market in this period. The OpenBot scout records here the jobs it finds.',
    );
    expect(element.querySelector('app-market-filters')).not.toBeNull();
  });

  it('offers to try again when the market fails to load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { element } = await openSkills((_jobs, _notes, postings) => {
      postings.failNextList = true;
    });
    clickText(element, 'Market');
    expect(element.textContent).toContain('Could not load the market.');

    clickText(element, 'Try again');

    expect(skillNames(element)).toEqual(['Azure', 'C#', 'AWS', 'Docker', 'English']);
  });

  it('goes back to the user own jobs', async () => {
    const { element } = await openSkills();
    clickText(element, 'Market');

    clickText(element, 'My jobs');

    expect(skillNames(element)).toEqual(['C#', 'Kubernetes', 'SQL', 'TypeScript', 'Docker']);
  });
});
