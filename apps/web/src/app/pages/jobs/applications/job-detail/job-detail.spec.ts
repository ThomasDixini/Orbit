import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SAMPLE_JOBS } from '../../../../core/jobs/fake-jobs-gateway';
import { JobApplication } from '../../../../core/jobs/jobs';
import { JobDetail, JobMoveRequest } from './job-detail';

const ACME: JobApplication = SAMPLE_JOBS[0];
const GLOBEX: JobApplication = SAMPLE_JOBS[1];
const TODAY = new Date(2026, 10, 12, 10, 0);

interface Rendered {
  fixture: ComponentFixture<JobDetail>;
  moves: JobMoveRequest[];
  events: string[];
}

function render(job: JobApplication = ACME): Rendered {
  const fixture = TestBed.createComponent(JobDetail);
  fixture.componentRef.setInput('job', job);
  fixture.componentRef.setInput('ownedKeys', new Set(['c#']));
  fixture.componentRef.setInput('today', TODAY);
  const moves: JobMoveRequest[] = [];
  const events: string[] = [];
  const instance = fixture.componentInstance;
  instance.moved.subscribe((request) => moves.push(request));
  instance.undone.subscribe(() => events.push('undone'));
  instance.edited.subscribe(() => events.push('edited'));
  instance.removed.subscribe(() => events.push('removed'));
  instance.closed.subscribe(() => events.push('closed'));
  fixture.detectChanges();
  return { fixture, moves, events };
}

function root(fixture: ComponentFixture<JobDetail>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function button(fixture: ComponentFixture<JobDetail>, label: string): HTMLButtonElement {
  const buttons = [...root(fixture).querySelectorAll<HTMLButtonElement>('button')];
  return buttons.find((candidate) => candidate.textContent!.trim() === label)!;
}

function field<T extends HTMLElement>(fixture: ComponentFixture<JobDetail>, name: string): T {
  return root(fixture).querySelector<T>(`[name="${name}"]`)!;
}

function setDay(fixture: ComponentFixture<JobDetail>, value: string): void {
  const input = field<HTMLInputElement>(fixture, 'day');
  input.value = value;
  input.dispatchEvent(new Event('input'));
  fixture.detectChanges();
}

function submitMove(fixture: ComponentFixture<JobDetail>): void {
  root(fixture)
    .querySelector<HTMLFormElement>('form')!
    .dispatchEvent(new SubmitEvent('submit', { cancelable: true }));
}

function listItems(fixture: ComponentFixture<JobDetail>, selector: string): string[] {
  return [...root(fixture).querySelectorAll(selector)].map(
    (item) =>
      [...item.children].map((child) => child.textContent!.trim()).join(' ') ||
      item.textContent!.trim(),
  );
}

describe('JobDetail', () => {
  it('shows the title, company and tags', () => {
    const { fixture } = render();

    expect(root(fixture).querySelector('h2')?.textContent).toBe('Backend developer');
    expect(listItems(fixture, '.company, .tags .ui-tag')).toEqual([
      'Acme',
      'LinkedIn',
      'On-site',
      'Submitted',
    ]);
  });

  it('links to the posting in a new tab without leaking the opener', () => {
    const { fixture } = render();

    const link = root(fixture).querySelector<HTMLAnchorElement>('.link a')!;

    expect(link.getAttribute('href')).toBe('https://acme.test/jobs/1');
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
  });

  it('shows no link when the job has none, and the notes when it has some', () => {
    const { fixture } = render(GLOBEX);

    expect(root(fixture).querySelector('.link')).toBeNull();
    expect(root(fixture).querySelector('.notes')?.textContent).toBe('Referred by Ana.');
  });

  it('marks the requirements the user owns', () => {
    const { fixture } = render();

    const owned = [...root(fixture).querySelectorAll('.requirements .owned')];

    expect(owned).toHaveLength(1);
    expect(owned[0].textContent).toContain('C#');
    expect(owned[0].textContent).toContain('You have this skill');
    expect(root(fixture).querySelectorAll('.requirements li')).toHaveLength(3);
  });

  it('lists the status history, newest first', () => {
    const { fixture } = render(GLOBEX);

    expect(listItems(fixture, '.history li')).toEqual([
      'Offer Nov 4',
      'Interview Oct 28',
      'Submitted Oct 20',
    ]);
  });

  it('offers every status but the current one, starting at the next one', () => {
    const { fixture } = render();

    const options = [...field<HTMLSelectElement>(fixture, 'status').options];

    expect(options.map((option) => option.value)).toEqual([
      'saved',
      'inReview',
      'interview',
      'offer',
      'rejected',
    ]);
    expect(field<HTMLSelectElement>(fixture, 'status').value).toBe('inReview');
  });

  it('limits the day from the last change to tomorrow and defaults to today', () => {
    const { fixture } = render();

    const day = field<HTMLInputElement>(fixture, 'day');

    expect([day.min, day.max, day.value]).toEqual(['2026-11-05', '2026-11-13', '2026-11-12']);
  });

  it('moves to the chosen status on the chosen day', () => {
    const { fixture, moves } = render();
    const status = field<HTMLSelectElement>(fixture, 'status');
    status.value = 'interview';
    status.dispatchEvent(new Event('change'));
    setDay(fixture, '2026-11-10');

    submitMove(fixture);

    expect(moves).toEqual([{ status: 'interview', on: '2026-11-10' }]);
  });

  it.each(['2026-11-04', '2026-11-14', ''])('does not move on the day %j', (day) => {
    const { fixture, moves } = render();
    setDay(fixture, day);

    submitMove(fixture);

    expect(moves).toEqual([]);
    expect(button(fixture, 'Move').disabled).toBe(true);
  });

  it('undoes the last move', () => {
    const { fixture, events } = render();

    button(fixture, 'Undo last move').click();

    expect(events).toEqual(['undone']);
  });

  it('cannot undo when the job has a single change', () => {
    const { fixture } = render(SAMPLE_JOBS[2]);

    expect(button(fixture, 'Undo last move').disabled).toBe(true);
  });

  it('asks to edit', () => {
    const { fixture, events } = render();

    button(fixture, 'Edit').click();

    expect(events).toEqual(['edited']);
  });

  it('asks before deleting and deletes only once confirmed', () => {
    const { fixture, events } = render();

    button(fixture, 'Delete').click();
    fixture.detectChanges();
    expect(events).toEqual([]);
    expect(root(fixture).textContent).toContain('Delete this job and its history?');

    root(fixture).querySelector<HTMLButtonElement>('.confirm .danger-text')!.click();

    expect(events).toEqual(['removed']);
  });

  it('keeps the job when the deletion is cancelled', () => {
    const { fixture, events } = render();
    button(fixture, 'Delete').click();
    fixture.detectChanges();

    button(fixture, 'Cancel').click();
    fixture.detectChanges();

    expect(events).toEqual([]);
    expect(root(fixture).querySelector('.confirm')).toBeNull();
  });

  it('closes with the Close button', () => {
    const { fixture, events } = render();

    button(fixture, 'Close').click();

    expect(events).toEqual(['closed']);
  });

  it('closes with Escape', () => {
    const { fixture, events } = render();

    root(fixture)
      .querySelector('.panel')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(events).toEqual(['closed']);
  });

  it('resets the move to the new job after a move', () => {
    const { fixture } = render();
    setDay(fixture, '2026-11-10');
    const moved = { ...ACME, status: 'inReview' as const };

    fixture.componentRef.setInput('job', {
      ...moved,
      statusChanges: [...ACME.statusChanges, { status: 'inReview', on: '2026-11-10' }],
    });
    fixture.detectChanges();

    expect(field<HTMLInputElement>(fixture, 'day').value).toBe('2026-11-12');
    expect(field<HTMLSelectElement>(fixture, 'status').value).toBe('interview');
  });
});
