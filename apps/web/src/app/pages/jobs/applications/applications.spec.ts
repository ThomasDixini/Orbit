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
import { FakeJobsGateway } from '../../../core/jobs/fake-jobs-gateway';
import { JobsGateway } from '../../../core/jobs/jobs-gateway';

async function openApplications(prepare: (gateway: FakeJobsGateway) => void = () => undefined) {
  const gateway = new FakeJobsGateway();
  prepare(gateway);
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      provideFakeBackupGateway(),
      provideFakeAccessTokensGateway(),
      { provide: Clock, useValue: new FixedClock(new Date(2026, 10, 12, 10, 0)) },
      { provide: IdGenerator, useClass: SequentialIdGenerator },
      { provide: JobsGateway, useValue: gateway },
    ],
  });
  TestBed.inject(SessionStore).start(fakeSession(), false);
  const harness = await RouterTestingHarness.create('/jobs/applications');
  harness.detectChanges();
  return { element: harness.routeNativeElement as HTMLElement, gateway };
}

function boardCards(element: HTMLElement): string[] {
  return [...element.querySelectorAll('app-job-board .card .title')].map((title) =>
    title.textContent!.trim(),
  );
}

function listTitles(element: HTMLElement): string[] {
  return [...element.querySelectorAll('app-job-list tbody .title')].map((title) =>
    title.textContent!.trim(),
  );
}

function clickText(element: HTMLElement, label: string): void {
  const buttons = [...element.querySelectorAll<HTMLButtonElement>('button')];
  buttons
    .find((candidate) => candidate.textContent!.replace(/\s+/g, ' ').trim() === label)!
    .click();
  TestBed.tick();
}

function clickChip(element: HTMLElement, label: string): void {
  const chips = [...element.querySelectorAll<HTMLButtonElement>('app-applications-toolbar button')];
  chips.find((chip) => chip.textContent!.includes(label))!.click();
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

function openJob(element: HTMLElement, title: string): void {
  const cards = [...element.querySelectorAll<HTMLElement>('app-job-board .card')];
  cards
    .find((card) => card.textContent!.includes(title))!
    .querySelector<HTMLButtonElement>('button.open')!
    .click();
  TestBed.tick();
}

function dragCard(element: HTMLElement, title: string, columnLabel: string): void {
  const cards = [...element.querySelectorAll<HTMLElement>('app-job-board .card')];
  const column = element.querySelector<HTMLElement>(`section[aria-label="${columnLabel}"]`)!;
  const events = ['dragstart', 'dragover', 'drop'];
  const targets = [cards.find((card) => card.textContent!.includes(title))!, column, column];
  events.forEach((type, index) =>
    targets[index].dispatchEvent(new Event(type, { bubbles: true, cancelable: true })),
  );
  TestBed.tick();
}

function failNextRequests(gateway: FakeJobsGateway): void {
  gateway.failure = new Error('offline');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
}

describe('Applications page', () => {
  it('opens under its route with the heading and the sent and saved counts', async () => {
    const { element } = await openApplications();

    expect(element.querySelector('h1')?.textContent?.trim()).toBe('Applications');
    expect(element.querySelector('.description')?.textContent?.trim()).toBe(
      '2 sent · 1 saved to apply',
    );
  });

  it('shows the board by default with a card in the column of each status', async () => {
    const { element } = await openApplications();

    expect(boardCards(element)).toEqual([
      'Platform engineer',
      'Backend developer',
      'Full-stack developer',
    ]);
    expect(element.querySelectorAll('app-job-board section')).toHaveLength(6);
  });

  it('counts the required skills owned on the cards', async () => {
    const { element } = await openApplications();

    expect(element.querySelector('app-job-board')?.textContent).toContain('You meet 2 of 2');
  });

  it('filters by what is typed in the search box, by title or company', async () => {
    const { element } = await openApplications();

    type(element, 'input[type="search"]', 'glob');

    expect(boardCards(element)).toEqual(['Full-stack developer']);
  });

  it('filters by source while the chip counts keep covering every job', async () => {
    const { element } = await openApplications();

    clickChip(element, 'Gupy');

    expect(boardCards(element)).toEqual(['Full-stack developer']);
    const labels = [...element.querySelectorAll('app-applications-toolbar button')].map((chip) =>
      chip.textContent!.replace(/\s+/g, ' ').trim(),
    );
    expect(labels).toContain('All sites 3');
    expect(labels).toContain('LinkedIn 1');
  });

  it('shows every job again with All sites', async () => {
    const { element } = await openApplications();
    clickChip(element, 'Gupy');

    clickChip(element, 'All sites');

    expect(boardCards(element)).toHaveLength(3);
  });

  it('switches to the list and back to the board', async () => {
    const { element } = await openApplications();

    clickChip(element, 'List');
    expect(listTitles(element)).toEqual([
      'Platform engineer',
      'Backend developer',
      'Full-stack developer',
    ]);
    expect(element.querySelector('app-job-board')).toBeNull();

    clickChip(element, 'Board');
    expect(element.querySelector('app-job-list')).toBeNull();
    expect(boardCards(element)).toHaveLength(3);
  });

  it('says so when no job matches the filters', async () => {
    const { element } = await openApplications();

    type(element, 'input[type="search"]', 'zzz');

    expect(element.textContent).toContain('No job matches these filters.');
    expect(element.querySelector('app-applications-toolbar')).not.toBeNull();
  });

  it('moves a card dropped on another column to that status today', async () => {
    const { element, gateway } = await openApplications();

    dragCard(element, 'Platform engineer', 'Submitted');

    expect(gateway.moves).toEqual([{ id: 'job-initech', status: 'applied', on: '2026-11-12' }]);
    expect(element.querySelector('section[aria-label="Submitted"]')?.textContent).toContain(
      'Platform engineer',
    );
  });

  it('does nothing when a card is dropped on its own column', async () => {
    const { element, gateway } = await openApplications();

    dragCard(element, 'Platform engineer', 'Saved');

    expect(gateway.moves).toEqual([]);
  });

  it('shows the update error when a drop fails', async () => {
    const { element, gateway } = await openApplications();
    failNextRequests(gateway);

    dragCard(element, 'Platform engineer', 'Submitted');

    expect(element.querySelector('[role="alert"]')?.textContent?.trim()).toBe(
      'Could not update the job.',
    );
  });

  it('opens the detail of a card and closes it with Close', async () => {
    const { element } = await openApplications();

    openJob(element, 'Backend developer');
    expect(element.querySelector('app-job-detail h2')?.textContent).toBe('Backend developer');

    clickText(element, 'Close');
    expect(element.querySelector('app-job-detail')).toBeNull();
  });

  it('closes the detail with Escape', async () => {
    const { element } = await openApplications();
    openJob(element, 'Backend developer');

    element
      .querySelector('app-job-detail .panel')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    TestBed.tick();

    expect(element.querySelector('app-job-detail')).toBeNull();
  });

  it('opens the detail of a row in the list', async () => {
    const { element } = await openApplications();
    clickChip(element, 'List');

    element.querySelector<HTMLElement>('app-job-list tbody tr')!.click();
    TestBed.tick();

    expect(element.querySelector('app-job-detail h2')?.textContent).toBe('Platform engineer');
  });

  it('moves a job from the detail with the chosen status and day', async () => {
    const { element, gateway } = await openApplications();
    openJob(element, 'Backend developer');
    const status = element.querySelector<HTMLSelectElement>('app-job-detail [name="status"]')!;
    status.value = 'interview';
    status.dispatchEvent(new Event('change'));
    type(element, 'app-job-detail [name="day"]', '2026-11-10');

    submit(element, 'app-job-detail form');

    expect(gateway.moves).toEqual([{ id: 'job-acme', status: 'interview', on: '2026-11-10' }]);
    expect(element.querySelector('app-job-detail .tags')?.textContent).toContain('Interview');
  });

  it('undoes the last move from the detail', async () => {
    const { element, gateway } = await openApplications();
    openJob(element, 'Backend developer');

    clickText(element, 'Undo last move');

    expect(gateway.undone).toEqual(['job-acme']);
    expect(element.querySelector('section[aria-label="Saved"]')?.textContent).toContain(
      'Backend developer',
    );
  });

  it('deletes a job after the confirmation and closes the detail', async () => {
    const { element, gateway } = await openApplications();
    openJob(element, 'Backend developer');
    clickText(element, 'Delete');
    expect(gateway.deleted).toEqual([]);

    element.querySelector<HTMLButtonElement>('app-job-detail .confirm .danger-text')!.click();
    TestBed.tick();

    expect(gateway.deleted).toEqual(['job-acme']);
    expect(element.querySelector('app-job-detail')).toBeNull();
    expect(boardCards(element)).not.toContain('Backend developer');
  });

  it('edits a job from the detail and goes back to it once saved', async () => {
    const { element, gateway } = await openApplications();
    openJob(element, 'Backend developer');

    clickText(element, 'Edit');
    expect(element.querySelector<HTMLInputElement>('app-job-form [name="title"]')!.value).toBe(
      'Backend developer',
    );
    type(element, 'app-job-form [name="title"]', 'Senior backend developer');
    submit(element, 'app-job-form form');

    expect(gateway.saved[0].id).toBe('job-acme');
    expect(element.querySelector('app-job-form')).toBeNull();
    expect(element.querySelector('app-job-detail h2')?.textContent).toBe(
      'Senior backend developer',
    );
  });

  it('goes back to the detail when the edit is cancelled', async () => {
    const { element, gateway } = await openApplications();
    openJob(element, 'Backend developer');
    clickText(element, 'Edit');

    clickText(element, 'Cancel');

    expect(element.querySelector('app-job-form')).toBeNull();
    expect(element.querySelector('app-job-detail')).not.toBeNull();
    expect(gateway.saved).toEqual([]);
  });

  it('opens the form from New job and creates a job through the gateway', async () => {
    const { element, gateway } = await openApplications();
    clickText(element, 'New job');
    type(element, 'input[name="title"]', 'Data engineer');
    type(element, 'input[name="company"]', 'Hooli');

    submit(element, 'app-job-form form');

    expect(gateway.saved).toHaveLength(1);
    expect(gateway.saved[0].id).toBe('id-1');
    expect(gateway.saved[0].draft).toMatchObject({
      title: 'Data engineer',
      company: 'Hooli',
      initialStatus: 'saved',
      on: '2026-11-12',
    });
  });

  it('closes the form and shows the new job once the save is accepted', async () => {
    const { element } = await openApplications();
    clickText(element, 'New job');
    type(element, 'input[name="title"]', 'Data engineer');
    type(element, 'input[name="company"]', 'Hooli');

    submit(element, 'app-job-form form');

    expect(element.querySelector('app-job-form')).toBeNull();
    expect(boardCards(element)).toContain('Data engineer');
  });

  it('keeps the form open with an alert when the save fails', async () => {
    const { element, gateway } = await openApplications();
    clickText(element, 'New job');
    type(element, 'input[name="title"]', 'Data engineer');
    type(element, 'input[name="company"]', 'Hooli');
    failNextRequests(gateway);

    submit(element, 'app-job-form form');

    expect(element.querySelector('app-job-form')).not.toBeNull();
    expect(element.querySelector('[role="alert"]')?.textContent?.trim()).toBe(
      'Could not save the job.',
    );
    expect(element.querySelector<HTMLInputElement>('input[name="title"]')!.value).toBe(
      'Data engineer',
    );
  });

  it('closes the form with Cancel without saving', async () => {
    const { element, gateway } = await openApplications();
    clickText(element, 'New job');

    clickText(element, 'Cancel');

    expect(element.querySelector('app-job-form')).toBeNull();
    expect(gateway.saved).toEqual([]);
  });

  it('offers to try again when the load fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { element, gateway } = await openApplications((fake) => {
      fake.failure = new Error('offline');
    });
    expect(element.textContent).toContain('Could not load the jobs.');

    gateway.failure = undefined;
    clickText(element, 'Try again');

    expect(gateway.listCalls).toBe(2);
    expect(boardCards(element)).toHaveLength(3);
  });

  it('explains an empty page', async () => {
    const { element } = await openApplications((fake) => {
      fake.jobsToServe = [];
    });

    expect(element.textContent).toContain('No jobs yet. Add the first job you are applying to.');
    expect(element.querySelector('app-applications-toolbar')).toBeNull();
  });
});
