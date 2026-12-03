import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../app.routes';
import { fakeSession } from '../../../core/auth/fake-auth-gateway';
import { SessionStore } from '../../../core/auth/session-store';
import { provideFakeBackupGateway } from '../../../core/backups/fake-backup-gateway';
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

function rows(element: HTMLElement): string[] {
  return [...element.querySelectorAll('.job')].map((row) =>
    [...row.querySelectorAll('span')].map((cell) => cell.textContent?.trim()).join(' | '),
  );
}

function clickText(element: HTMLElement, label: string): void {
  const buttons = [...element.querySelectorAll<HTMLButtonElement>('button')];
  buttons.find((candidate) => candidate.textContent?.trim() === label)!.click();
  TestBed.tick();
}

function type(element: HTMLElement, selector: string, value: string): void {
  const field = element.querySelector<HTMLInputElement>(selector)!;
  field.value = value;
  field.dispatchEvent(new Event('input'));
  TestBed.tick();
}

function submitForm(element: HTMLElement): void {
  element
    .querySelector<HTMLFormElement>('app-job-form form')!
    .dispatchEvent(new SubmitEvent('submit', { cancelable: true }));
  TestBed.tick();
}

describe('Applications page', () => {
  it('opens under its route with the title, company and status of each job', async () => {
    const { element } = await openApplications();

    expect(element.querySelector('h1')?.textContent?.trim()).toBe('Applications');
    expect(rows(element)).toEqual([
      'Backend developer | Acme | Submitted',
      'Full-stack developer | Globex | Offer',
      'Platform engineer | Initech | Saved',
    ]);
  });

  it('opens the form from New job and creates a job through the gateway', async () => {
    const { element, gateway } = await openApplications();
    clickText(element, 'New job');
    type(element, 'input[name="title"]', 'Data engineer');
    type(element, 'input[name="company"]', 'Hooli');

    submitForm(element);

    expect(gateway.saved).toHaveLength(1);
    expect(gateway.saved[0].id).toBe('id-1');
    expect(gateway.saved[0].draft).toMatchObject({
      title: 'Data engineer',
      company: 'Hooli',
      initialStatus: 'saved',
      on: '2026-11-12',
    });
  });

  it('closes the form and lists the new job once the save is accepted', async () => {
    const { element } = await openApplications();
    clickText(element, 'New job');
    type(element, 'input[name="title"]', 'Data engineer');
    type(element, 'input[name="company"]', 'Hooli');

    submitForm(element);

    expect(element.querySelector('app-job-form')).toBeNull();
    expect(rows(element)).toContain('Data engineer | Hooli | Saved');
  });

  it('keeps the form open with an alert when the save fails', async () => {
    const { element, gateway } = await openApplications();
    clickText(element, 'New job');
    type(element, 'input[name="title"]', 'Data engineer');
    type(element, 'input[name="company"]', 'Hooli');
    gateway.failure = new Error('offline');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    submitForm(element);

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
    expect(rows(element)).toHaveLength(3);
  });

  it('explains an empty page', async () => {
    const { element } = await openApplications((fake) => {
      fake.jobsToServe = [];
    });

    expect(element.textContent).toContain('No jobs yet. Add the first job you are applying to.');
  });
});
