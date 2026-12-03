import { TestBed } from '@angular/core/testing';
import { BestSource, FunnelRow } from '../../../../core/jobs/dashboard-view';
import { spacedText } from '../spaced-text.testing';
import { FunnelCard } from './funnel-card';

const ROWS: readonly FunnelRow[] = [
  { step: 'applied', label: 'Sent', count: 4, percent: 100 },
  { step: 'responded', label: 'Responded', count: 2, percent: 50 },
  { step: 'interview', label: 'Reached interview', count: 1, percent: 25 },
  { step: 'offer', label: 'Offer', count: 0, percent: 0 },
];

function render(bestSource?: BestSource): HTMLElement {
  const fixture = TestBed.createComponent(FunnelCard);
  fixture.componentRef.setInput('rows', ROWS);
  fixture.componentRef.setInput('bestSource', bestSource);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('FunnelCard', () => {
  it('shows one row per step with its count and share', () => {
    const element = render();

    const steps = [...element.querySelectorAll('.step-text')].map(spacedText);

    expect(steps).toEqual([
      'Sent 4 · 100%',
      'Responded 2 · 50%',
      'Reached interview 1 · 25%',
      'Offer 0 · 0%',
    ]);
  });

  it('sizes each bar by its share', () => {
    const element = render();

    const widths = [...element.querySelectorAll<HTMLElement>('.fill')].map(
      (fill) => fill.style.width,
    );

    expect(widths).toEqual(['100%', '50%', '25%', '0%']);
  });

  it('names the site with most answers', () => {
    const element = render({ source: 'gupy', percent: 40 });

    expect(element.querySelector('.best')?.textContent?.trim()).toBe(
      'Gupy is the site with most answers so far: 40% of the applications sent there.',
    );
  });

  it('leaves the sentence out without a best site', () => {
    const element = render();

    expect(element.querySelector('.best')).toBeNull();
  });
});
