import { TestBed } from '@angular/core/testing';
import { JobSearchSummary } from '../../../../core/jobs/job-search-summary';
import { StatTiles } from './stat-tiles';

const SUMMARY: JobSearchSummary = {
  mapped: 10,
  applied: 8,
  savedToApply: 2,
  inProgress: 3,
  responded: 4,
  responseRate: 0.5,
  interviews: 2,
  interviewRate: 0.25,
  since: '2026-11-01',
  funnel: [],
};

function render(summary: JobSearchSummary = SUMMARY): HTMLElement {
  const fixture = TestBed.createComponent(StatTiles);
  fixture.componentRef.setInput('summary', summary);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

function tileTexts(element: HTMLElement): string[][] {
  return [...element.querySelectorAll('.tile')].map((tile) =>
    [...tile.querySelectorAll('p')].map((line) => line.textContent!.replace(/\s+/g, ' ').trim()),
  );
}

describe('StatTiles', () => {
  it('shows the four numbers with their captions', () => {
    const element = render();

    expect(tileTexts(element)).toEqual([
      ['Applications sent', '8', '2 saved to apply'],
      ['In progress', '3', 'In review or interview'],
      ['Response rate', '50%', '4 of 8 responded'],
      ['Interviews', '2', '25% of applications'],
    ]);
  });

  it('shows zero rates while nothing was applied to', () => {
    const element = render({ ...SUMMARY, applied: 0, responded: 0, responseRate: 0 });

    expect(tileTexts(element)[2]).toEqual(['Response rate', '0%', '0 of 0 responded']);
  });
});

describe('StatTiles with a single job', () => {
  it('uses the singular captions', () => {
    const element = render({ ...SUMMARY, applied: 1, responded: 1, savedToApply: 1 });

    const captions = [...element.querySelectorAll('.caption')].map((line) =>
      line.textContent!.trim(),
    );

    expect(captions[0]).toBe('1 saved to apply');
    expect(captions[2]).toBe('1 of 1 responded');
  });
});
