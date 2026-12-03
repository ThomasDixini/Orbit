import { TestBed } from '@angular/core/testing';
import { SourceRow } from '../../../../core/jobs/dashboard-view';
import { spacedText } from '../spaced-text.testing';
import { SourcesCard } from './sources-card';

const ROWS: readonly SourceRow[] = [
  { source: 'linkedIn', jobs: 4, barPercent: 100, responsePercent: 25 },
  { source: 'referral', jobs: 2, barPercent: 50, responsePercent: 0 },
  { source: 'indeed', jobs: 1, barPercent: 25, responsePercent: undefined },
];

function render(): HTMLElement {
  const fixture = TestBed.createComponent(SourcesCard);
  fixture.componentRef.setInput('rows', ROWS);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('SourcesCard', () => {
  it('names the columns', () => {
    const element = render();

    const headings = [...element.querySelectorAll('thead th')].map((cell) =>
      cell.textContent!.trim(),
    );

    expect(headings).toEqual(['Site', 'Jobs', 'Responded']);
  });

  it('shows one row per site with its jobs and response rate', () => {
    const element = render();

    const rows = [...element.querySelectorAll('tbody tr')].map(spacedText);

    expect(rows).toEqual(['LinkedIn 4 25%', 'Referral 2 0%', 'Indeed 1 —']);
  });

  it('sizes each jobs bar against the largest site', () => {
    const element = render();

    const widths = [...element.querySelectorAll<HTMLElement>('.fill')].map(
      (fill) => fill.style.width,
    );

    expect(widths).toEqual(['100%', '50%', '25%']);
  });
});
