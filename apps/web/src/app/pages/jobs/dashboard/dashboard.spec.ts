import { TestBed } from '@angular/core/testing';
import { Dashboard } from './dashboard';

describe('Dashboard page', () => {
  it('shows its heading and the coming-next note', () => {
    const fixture = TestBed.createComponent(Dashboard);

    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h1')?.textContent?.trim()).toBe('Dashboard');
    expect(element.querySelector('.placeholder')?.textContent?.trim()).toBe('Coming next');
  });
});
