import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ColorPicker } from './color-picker';

const SWATCHES = [
  { color: '#86EFAC', label: 'Green' },
  { color: '#7DD3FC', label: 'Blue' },
];

function render(color: string): ComponentFixture<ColorPicker> {
  TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'en-US' }] });
  const fixture = TestBed.createComponent(ColorPicker);
  fixture.componentRef.setInput('swatches', SWATCHES);
  fixture.componentRef.setInput('color', color);
  fixture.detectChanges();
  return fixture;
}

function elements<TElement extends Element>(
  fixture: ComponentFixture<ColorPicker>,
  selector: string,
): TElement[] {
  return [...(fixture.nativeElement as HTMLElement).querySelectorAll<TElement>(selector)];
}

function customInput(fixture: ComponentFixture<ColorPicker>): HTMLInputElement {
  return elements<HTMLInputElement>(fixture, 'input[type="color"]')[0];
}

function pressed(fixture: ComponentFixture<ColorPicker>): (string | null)[] {
  return elements(fixture, '.swatch').map((swatch) => swatch.getAttribute('aria-pressed'));
}

function isCustomSelected(fixture: ComponentFixture<ColorPicker>): boolean {
  return elements(fixture, '.custom.selected').length === 1;
}

describe('ColorPicker', () => {
  it('marks the swatch of the current color, whatever its case', () => {
    const fixture = render('#7dd3fc');

    expect([pressed(fixture), isCustomSelected(fixture)]).toEqual([['false', 'true'], false]);
  });

  it('marks the custom choice for a color no swatch has', () => {
    const fixture = render('#123ABC');

    expect([pressed(fixture), isCustomSelected(fixture), customInput(fixture).value]).toEqual([
      ['false', 'false'],
      true,
      '#123abc',
    ]);
  });

  it('takes the color of a clicked swatch', () => {
    const fixture = render('#86EFAC');

    elements<HTMLButtonElement>(fixture, '.swatch')[1].click();

    expect(fixture.componentInstance.color()).toBe('#7DD3FC');
  });

  it('takes a custom color in upper case', () => {
    const fixture = render('#86EFAC');
    const input = customInput(fixture);

    input.value = '#ff8800';
    input.dispatchEvent(new Event('input'));

    expect(fixture.componentInstance.color()).toBe('#FF8800');
  });
});
