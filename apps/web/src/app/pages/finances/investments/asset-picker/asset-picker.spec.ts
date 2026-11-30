import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AssetPicker } from './asset-picker';

const OPTIONS = [
  { id: 'petr4', name: 'PETR4', isSold: false },
  { id: 'cdb', name: 'CDB', isSold: true },
];

function render(selected: readonly string[] = []): ComponentFixture<AssetPicker> {
  TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'en-US' }] });
  const fixture = TestBed.createComponent(AssetPicker);
  fixture.componentRef.setInput('options', OPTIONS);
  fixture.componentRef.setInput('selected', selected);
  fixture.detectChanges();
  return fixture;
}

function element<TElement extends Element>(
  fixture: ComponentFixture<AssetPicker>,
  selector: string,
): TElement | null {
  return (fixture.nativeElement as HTMLElement).querySelector<TElement>(selector);
}

function open(fixture: ComponentFixture<AssetPicker>): void {
  element<HTMLButtonElement>(fixture, '.toggle')!.click();
  fixture.detectChanges();
}

function text(fixture: ComponentFixture<AssetPicker>, selector: string): string {
  return element(fixture, selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

describe('AssetPicker', () => {
  it.each([
    { selected: [], shown: 'All ▾' },
    { selected: ['petr4'], shown: 'PETR4 ▾' },
    { selected: ['petr4', 'cdb'], shown: '2 assets ▾' },
  ])('shows $shown on its button', ({ selected, shown }) => {
    expect(text(render(selected), '.toggle')).toBe(shown);
  });

  it('checks the picked assets, marks the sold ones and reports a toggle', () => {
    const fixture = render(['cdb']);
    const toggledIds: string[] = [];
    fixture.componentInstance.toggleAsset.subscribe((id) => toggledIds.push(id));

    open(fixture);
    element<HTMLInputElement>(fixture, 'input[value="petr4"]')!.click();

    expect([
      element<HTMLInputElement>(fixture, 'input[value="cdb"]')!.checked,
      text(fixture, '.option:last-child'),
      toggledIds,
    ]).toEqual([true, 'CDB · sold', ['petr4']]);
  });

  it('asks to clear the picked assets', () => {
    const fixture = render(['cdb']);
    let clears = 0;
    fixture.componentInstance.clearAssets.subscribe(() => clears++);

    open(fixture);
    element<HTMLButtonElement>(fixture, '.panel button')!.click();

    expect(clears).toBe(1);
  });

  it('closes on Escape and on a click outside', () => {
    const fixture = render();

    open(fixture);
    element(fixture, '.toggle')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    fixture.detectChanges();
    const afterEscape = element(fixture, '.panel');
    open(fixture);
    document.body.click();
    fixture.detectChanges();

    expect([afterEscape, element(fixture, '.panel')]).toEqual([null, null]);
  });
});
