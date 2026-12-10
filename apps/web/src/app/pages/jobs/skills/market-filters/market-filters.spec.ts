import { TestBed } from '@angular/core/testing';
import { MarketFilters } from './market-filters';

function render() {
  const fixture = TestBed.createComponent(MarketFilters);
  fixture.detectChanges();
  return { fixture, element: fixture.nativeElement as HTMLElement };
}

function labels(element: HTMLElement): string[] {
  return [...element.querySelectorAll('button')].map((button) => button.textContent!.trim());
}

function pressed(element: HTMLElement): string[] {
  return [...element.querySelectorAll('button[aria-pressed="true"]')].map((button) =>
    button.textContent!.trim(),
  );
}

function press(element: HTMLElement, label: string): void {
  [...element.querySelectorAll('button')]
    .find((button) => button.textContent!.trim() === label)!
    .click();
  TestBed.tick();
}

describe('MarketFilters', () => {
  it('offers the periods and the regions', () => {
    const { element } = render();

    expect(labels(element)).toEqual([
      'Last 30 days',
      'Last 90 days',
      'Last 365 days',
      'Everywhere',
      'Brazil',
      'Abroad',
    ]);
  });

  it('starts on the last 30 days everywhere', () => {
    const { element } = render();

    expect(pressed(element)).toEqual(['Last 30 days', 'Everywhere']);
  });

  it('changes the period and the region it is bound to', () => {
    const { fixture, element } = render();

    press(element, 'Last 90 days');
    press(element, 'Abroad');

    expect(fixture.componentInstance.period()).toBe(90);
    expect(fixture.componentInstance.region()).toBe('abroad');
    expect(pressed(element)).toEqual(['Last 90 days', 'Abroad']);
  });
});
