import { TestBed } from '@angular/core/testing';
import { OffersView } from '../../../../core/jobs/dashboard-view';
import { OffersCard } from './offers-card';

function render(offers: OffersView): HTMLElement {
  const fixture = TestBed.createComponent(OffersCard);
  fixture.componentRef.setInput('offers', offers);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('OffersCard', () => {
  it('shows the count and the companies', () => {
    const element = render({ count: 2, companies: ['Acme', 'Globex'] });

    expect(element.querySelector('.count')?.textContent?.trim()).toBe('2');
    expect([...element.querySelectorAll('li')].map((item) => item.textContent!.trim())).toEqual([
      'Acme',
      'Globex',
    ]);
  });

  it('is hidden without offers', () => {
    const element = render({ count: 0, companies: [] });

    expect(element.querySelector('section')).toBeNull();
  });
});
