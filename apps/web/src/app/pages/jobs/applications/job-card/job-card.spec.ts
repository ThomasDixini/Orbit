import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { buildJob, walk } from '../../../../core/jobs/job-builder.testing';
import { RequirementMatch } from '../../../../core/jobs/job-progress';
import { JobApplication } from '../../../../core/jobs/jobs';
import { JobCard } from './job-card';

const JOB = buildJob({
  title: 'Backend developer',
  company: 'Acme',
  source: 'linkedIn',
  changes: walk('saved', 'applied'),
});

function render(
  job: JobApplication = JOB,
  match: RequirementMatch = { met: 1, total: 2 },
  locale = 'en-US',
): ComponentFixture<JobCard> {
  TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: locale }] });
  const fixture = TestBed.createComponent(JobCard);
  fixture.componentRef.setInput('job', job);
  fixture.componentRef.setInput('match', match);
  fixture.detectChanges();
  return fixture;
}

function card(fixture: ComponentFixture<JobCard>): HTMLElement {
  return (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.card')!;
}

function opener(fixture: ComponentFixture<JobCard>): HTMLButtonElement {
  return card(fixture).querySelector<HTMLButtonElement>('button.open')!;
}

function text(fixture: ComponentFixture<JobCard>): string {
  const parts = (fixture.nativeElement as HTMLElement).querySelectorAll(
    '.title, .company, .ui-tag, .match, .moved',
  );
  return [...parts].map((part) => part.textContent!.replace(/\s+/g, ' ').trim()).join(' ');
}

describe('JobCard', () => {
  it('shows the title, company, source, work mode and match', () => {
    const fixture = render();

    expect(text(fixture)).toBe('Backend developer Acme LinkedIn Remote You meet 1 of 2 Nov 2');
  });

  it('hides the match when the job has no required skills', () => {
    const fixture = render(JOB, { met: 0, total: 0 });

    expect(text(fixture)).not.toContain('You meet');
  });

  it('formats the latest change day with the active locale', () => {
    const fixture = render(JOB, { met: 1, total: 2 }, 'pt-BR');

    expect(text(fixture)).toContain('2 de nov.');
  });

  it('opens when its title button is pressed', () => {
    const fixture = render();
    const opened = vi.fn();
    fixture.componentInstance.opened.subscribe(opened);

    opener(fixture).click();

    expect(opened).toHaveBeenCalledTimes(1);
  });

  // A native button gets Enter, Space and focus from the browser; Sonar flagged role="button".
  it('opens through a native button named after the job, inside the title heading', () => {
    const button = opener(render());

    expect([
      button.tagName,
      button.type,
      button.closest('h3') !== null,
      button.textContent?.trim(),
    ]).toEqual(['BUTTON', 'button', true, JOB.title]);
  });

  it('is draggable and reports where a drag starts and ends', () => {
    const fixture = render();
    const started = vi.fn();
    const ended = vi.fn();
    fixture.componentInstance.dragStarted.subscribe(started);
    fixture.componentInstance.dragEnded.subscribe(ended);

    card(fixture).dispatchEvent(new Event('dragstart'));
    card(fixture).dispatchEvent(new Event('dragend'));

    expect(card(fixture).getAttribute('draggable')).toBe('true');
    expect(started).toHaveBeenCalledTimes(1);
    expect(ended).toHaveBeenCalledTimes(1);
  });
});
