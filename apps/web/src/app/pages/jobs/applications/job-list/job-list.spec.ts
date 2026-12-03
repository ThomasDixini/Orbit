import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SAMPLE_JOBS } from '../../../../core/jobs/fake-jobs-gateway';
import { JobList } from './job-list';

function render(locale = 'en-US'): { fixture: ComponentFixture<JobList>; opened: string[] } {
  TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: locale }] });
  const fixture = TestBed.createComponent(JobList);
  fixture.componentRef.setInput('jobs', SAMPLE_JOBS);
  fixture.componentRef.setInput('ownedKeys', new Set(['c#']));
  const opened: string[] = [];
  fixture.componentInstance.opened.subscribe((id) => opened.push(id));
  fixture.detectChanges();
  return { fixture, opened };
}

function rows(fixture: ComponentFixture<JobList>): HTMLElement[] {
  return [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('tbody tr')];
}

function cells(row: HTMLElement): string[] {
  return [...row.querySelectorAll('td')].map((cell) =>
    [...cell.querySelectorAll('.title, .company')].length > 0
      ? [...cell.querySelectorAll('.title, .company')].map((part) => part.textContent).join(' ')
      : cell.textContent!.trim(),
  );
}

describe('JobList', () => {
  it('names the columns', () => {
    const { fixture } = render();

    const heads = [...(fixture.nativeElement as HTMLElement).querySelectorAll('th')];

    expect(heads.map((head) => head.textContent!.trim())).toEqual([
      'Job',
      'Source',
      'Work mode',
      'Status',
      'Match',
      'Last move',
    ]);
  });

  it('lists the jobs in the order of the board columns', () => {
    const { fixture } = render();

    expect(rows(fixture).map(cells)).toEqual([
      ['Platform engineer Initech', 'Indeed', 'Hybrid', 'Saved', '0/1', 'Nov 1'],
      ['Backend developer Acme', 'LinkedIn', 'On-site', 'Submitted', '1/2', 'Nov 5'],
      ['Full-stack developer Globex', 'Gupy', 'Remote', 'Offer', '0/1', 'Nov 4'],
    ]);
  });

  it('shows a dash for a job with no required skills', () => {
    const { fixture } = render();
    fixture.componentRef.setInput('jobs', [{ ...SAMPLE_JOBS[0], requirements: [] }]);
    fixture.detectChanges();

    expect(cells(rows(fixture)[0])[4]).toBe('—');
  });

  it('formats the last move with the active locale', () => {
    const { fixture } = render('pt-BR');

    expect(cells(rows(fixture)[0])[5]).toBe('1 de nov.');
  });

  it('opens a job on click', () => {
    const { fixture, opened } = render();

    rows(fixture)[1].click();

    expect(opened).toEqual(['job-acme']);
  });

  it('opens a job with Enter', () => {
    const { fixture, opened } = render();

    rows(fixture)[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));

    expect(opened).toEqual(['job-globex']);
  });
});
