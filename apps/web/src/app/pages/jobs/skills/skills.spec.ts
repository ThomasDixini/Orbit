import { TestBed } from '@angular/core/testing';
import { Skills } from './skills';

describe('Skills page', () => {
  it('shows its heading and the coming-next note', () => {
    const fixture = TestBed.createComponent(Skills);

    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h1')?.textContent?.trim()).toBe('Skills');
    expect(element.querySelector('.placeholder')?.textContent?.trim()).toBe('Coming next');
  });
});
