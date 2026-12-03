import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Clock } from '../../../core/calendar/clock';
import { FixedClock } from '../../../core/calendar/fixed-clock';
import { SAMPLE_JOBS } from '../../../core/jobs/fake-jobs-gateway';
import { JobApplication, JobDraft } from '../../../core/jobs/jobs';
import { JobForm } from './job-form';

interface Saved {
  id: string | null;
  draft: JobDraft;
}

interface Rendered {
  fixture: ComponentFixture<JobForm>;
  saved: Saved[];
  cancelled: number[];
}

const ACME: JobApplication = SAMPLE_JOBS[0];

function render(job: JobApplication | null = null): Rendered {
  TestBed.configureTestingModule({
    providers: [{ provide: Clock, useValue: new FixedClock(new Date(2026, 10, 12, 10, 0)) }],
  });
  const fixture = TestBed.createComponent(JobForm);
  fixture.componentRef.setInput('job', job);
  const saved: Saved[] = [];
  const cancelled: number[] = [];
  fixture.componentInstance.saved.subscribe((value) => saved.push(value));
  fixture.componentInstance.cancelled.subscribe(() => cancelled.push(1));
  fixture.detectChanges();
  return { fixture, saved, cancelled };
}

function root(fixture: ComponentFixture<JobForm>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function field<T extends HTMLElement>(fixture: ComponentFixture<JobForm>, name: string): T {
  const found = root(fixture).querySelector<T>(`[name="${name}"]`);
  if (found === null) throw new Error(`Expected a field named "${name}" in the form`);
  return found;
}

function type(fixture: ComponentFixture<JobForm>, name: string, value: string): void {
  const input = field<HTMLInputElement | HTMLTextAreaElement>(fixture, name);
  input.value = value;
  input.dispatchEvent(new Event('input'));
  fixture.detectChanges();
}

function choose(fixture: ComponentFixture<JobForm>, name: string, value: string): void {
  const select = field<HTMLSelectElement>(fixture, name);
  select.value = value;
  select.dispatchEvent(new Event('change'));
  fixture.detectChanges();
}

function fillRequired(fixture: ComponentFixture<JobForm>): void {
  type(fixture, 'title', '  Backend developer ');
  type(fixture, 'company', ' Acme ');
}

function saveButton(fixture: ComponentFixture<JobForm>): HTMLButtonElement {
  return root(fixture).querySelector<HTMLButtonElement>('button[type="submit"]')!;
}

function submit(fixture: ComponentFixture<JobForm>): void {
  root(fixture)
    .querySelector('form')!
    .dispatchEvent(new SubmitEvent('submit', { cancelable: true }));
  fixture.detectChanges();
}

function optionValues(fixture: ComponentFixture<JobForm>, name: string): string[] {
  return Array.from(field<HTMLSelectElement>(fixture, name).options).map((option) => option.value);
}

describe('JobForm when creating', () => {
  it('shows the new heading with the saved status and today as defaults', () => {
    const { fixture } = render();

    expect(root(fixture).querySelector('h3')!.textContent).toContain('New job');
    expect(field<HTMLSelectElement>(fixture, 'initialStatus').value).toBe('saved');
    expect(field<HTMLInputElement>(fixture, 'day').value).toBe('2026-11-12');
  });

  it('offers every source, work mode and status', () => {
    const { fixture } = render();

    expect(optionValues(fixture, 'source')).toHaveLength(7);
    expect(optionValues(fixture, 'workMode')).toEqual(['remote', 'hybrid', 'onSite']);
    expect(optionValues(fixture, 'initialStatus')).toEqual([
      'saved',
      'applied',
      'inReview',
      'interview',
      'offer',
      'rejected',
    ]);
  });

  it('emits a null id and a trimmed draft with the defaults', () => {
    const { fixture, saved } = render();

    fillRequired(fixture);
    submit(fixture);

    expect(saved).toEqual([
      {
        id: null,
        draft: {
          title: 'Backend developer',
          company: 'Acme',
          source: 'linkedIn',
          workMode: 'remote',
          notes: '',
          requirements: [],
          initialStatus: 'saved',
          on: '2026-11-12',
        },
      },
    ]);
  });

  it('emits the chosen options, link, notes, requirements, status and day', () => {
    const { fixture, saved } = render();

    fillRequired(fixture);
    choose(fixture, 'source', 'gupy');
    choose(fixture, 'workMode', 'hybrid');
    choose(fixture, 'initialStatus', 'applied');
    type(fixture, 'day', '2026-11-10');
    type(fixture, 'url', ' https://acme.test/jobs/1 ');
    type(fixture, 'notes', 'Referred by Ana.');
    type(fixture, 'skill', 'C#');
    root(fixture).querySelector<HTMLButtonElement>('.add-row button')!.click();
    submit(fixture);

    expect(saved[0].draft).toEqual({
      title: 'Backend developer',
      company: 'Acme',
      source: 'gupy',
      workMode: 'hybrid',
      url: 'https://acme.test/jobs/1',
      notes: 'Referred by Ana.',
      requirements: [{ name: 'C#', level: 'required' }],
      initialStatus: 'applied',
      on: '2026-11-10',
    });
  });

  it('keeps Save disabled until the title and company are filled', () => {
    const { fixture, saved } = render();

    type(fixture, 'title', '   ');
    submit(fixture);

    expect(saveButton(fixture).disabled).toBe(true);
    expect(saved).toEqual([]);
  });

  it('blocks a title or company over 80 characters', () => {
    const { fixture } = render();
    fillRequired(fixture);

    type(fixture, 'company', 'c'.repeat(81));

    expect(saveButton(fixture).disabled).toBe(true);
  });

  it('blocks a link that is not an http or https address', () => {
    const { fixture } = render();
    fillRequired(fixture);

    type(fixture, 'url', 'acme.test');

    expect(saveButton(fixture).disabled).toBe(true);
  });

  it('blocks notes over 4000 characters', () => {
    const { fixture } = render();
    fillRequired(fixture);

    type(fixture, 'notes', 'n'.repeat(4001));

    expect(saveButton(fixture).disabled).toBe(true);
  });

  it('blocks a missing day and a day after tomorrow', () => {
    const { fixture } = render();
    fillRequired(fixture);

    type(fixture, 'day', '');
    const withoutDay = saveButton(fixture).disabled;
    type(fixture, 'day', '2026-11-14');

    expect([withoutDay, saveButton(fixture).disabled]).toEqual([true, true]);
  });

  it('accepts tomorrow as the day', () => {
    const { fixture } = render();
    fillRequired(fixture);

    type(fixture, 'day', '2026-11-13');

    expect(saveButton(fixture).disabled).toBe(false);
  });

  it('limits the fields with maxlength', () => {
    const { fixture } = render();

    expect(field<HTMLInputElement>(fixture, 'title').maxLength).toBe(80);
    expect(field<HTMLInputElement>(fixture, 'url').maxLength).toBe(500);
    expect(field<HTMLTextAreaElement>(fixture, 'notes').maxLength).toBe(4000);
  });

  it('emits cancelled from the Cancel button and from Escape', () => {
    const { fixture, cancelled } = render();

    root(fixture).querySelector<HTMLButtonElement>('.actions .ui-button-ghost')!.click();
    root(fixture)
      .querySelector('form')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(cancelled).toHaveLength(2);
  });
});

describe('JobForm when editing', () => {
  it('shows the edit heading and prefills the job without the status and day fields', () => {
    const { fixture } = render(ACME);

    expect(root(fixture).querySelector('h3')!.textContent).toContain('Edit job');
    expect(field<HTMLInputElement>(fixture, 'title').value).toBe('Backend developer');
    expect(field<HTMLSelectElement>(fixture, 'source').value).toBe('linkedIn');
    expect(field<HTMLSelectElement>(fixture, 'workMode').value).toBe('onSite');
    expect(field<HTMLInputElement>(fixture, 'url').value).toBe('https://acme.test/jobs/1');
    expect(root(fixture).querySelectorAll('.chip-name')).toHaveLength(3);
    expect(root(fixture).querySelector('[name="initialStatus"]')).toBeNull();
    expect(root(fixture).querySelector('[name="day"]')).toBeNull();
  });

  it('emits the job id with the changed details and the job current status and day', () => {
    const { fixture, saved } = render(ACME);

    type(fixture, 'title', 'Senior backend developer');
    choose(fixture, 'workMode', 'remote');
    submit(fixture);

    expect(saved).toEqual([
      {
        id: 'job-acme',
        draft: {
          title: 'Senior backend developer',
          company: 'Acme',
          source: 'linkedIn',
          workMode: 'remote',
          url: 'https://acme.test/jobs/1',
          notes: '',
          requirements: ACME.requirements,
          initialStatus: 'applied',
          on: '2026-11-05',
        },
      },
    ]);
  });

  it('leaves the link out of the draft once it is cleared', () => {
    const { fixture, saved } = render(ACME);

    type(fixture, 'url', '');
    submit(fixture);

    expect('url' in saved[0].draft).toBe(false);
  });

  it('removes a requirement chip from the saved draft', () => {
    const { fixture, saved } = render(ACME);

    root(fixture).querySelector<HTMLButtonElement>('.chip-remove')!.click();
    fixture.detectChanges();
    submit(fixture);

    expect(saved[0].draft.requirements.map((requirement) => requirement.name)).toEqual([
      'SQL',
      'Docker',
    ]);
  });
});
