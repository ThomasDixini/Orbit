import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PartMoveForm } from './part-move-form';

function render(leftCents = 20000): ComponentFixture<PartMoveForm> {
  const fixture = TestBed.createComponent(PartMoveForm);
  fixture.componentRef.setInput('fromName', 'Leisure');
  fixture.componentRef.setInput('leftCents', leftCents);
  fixture.componentRef.setInput('targets', [
    { id: 'invest', name: 'Investments' },
    { id: 'fixed', name: 'Fixed costs' },
  ]);
  fixture.detectChanges();
  return fixture;
}

function element(fixture: ComponentFixture<PartMoveForm>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function amountField(fixture: ComponentFixture<PartMoveForm>): HTMLInputElement {
  return element(fixture).querySelector<HTMLInputElement>('input[name="moveAmount"]')!;
}

function moveButton(fixture: ComponentFixture<PartMoveForm>): HTMLButtonElement {
  return element(fixture).querySelector<HTMLButtonElement>('[type="submit"]')!;
}

function typeAmount(fixture: ComponentFixture<PartMoveForm>, text: string): void {
  const field = amountField(fixture);
  field.value = text;
  field.dispatchEvent(new Event('input'));
  fixture.detectChanges();
}

function submit(fixture: ComponentFixture<PartMoveForm>): void {
  element(fixture)
    .querySelector('form')!
    .dispatchEvent(new SubmitEvent('submit', { cancelable: true }));
}

describe('PartMoveForm', () => {
  it('starts from everything that is left, towards the first part', () => {
    const fixture = render();
    const confirmed: unknown[] = [];
    fixture.componentInstance.confirm.subscribe((value) => confirmed.push(value));

    submit(fixture);

    expect([amountField(fixture).value, confirmed]).toEqual([
      '200.00',
      [{ toPartId: 'invest', cents: 20000 }],
    ]);
  });

  it('moves the amount typed to the part picked', () => {
    const fixture = render();
    const confirmed: unknown[] = [];
    fixture.componentInstance.confirm.subscribe((value) => confirmed.push(value));
    const target = element(fixture).querySelector<HTMLSelectElement>('select[name="moveTarget"]')!;

    typeAmount(fixture, '150,5');
    target.value = 'fixed';
    target.dispatchEvent(new Event('change'));
    submit(fixture);

    expect(confirmed).toEqual([{ toPartId: 'fixed', cents: 15050 }]);
  });

  it('refuses more than what is left, and says how much it can be', () => {
    const fixture = render();

    typeAmount(fixture, '200.01');

    expect([
      moveButton(fixture).disabled,
      element(fixture).querySelector('.error')?.textContent?.trim(),
    ]).toEqual([true, 'Enter an amount up to 200.00, like 200.00.']);
  });

  it('refuses an amount of zero and one that cannot be read', () => {
    const fixture = render();

    const disabled = ['0', 'abc'].map((text) => {
      typeAmount(fixture, text);
      return moveButton(fixture).disabled;
    });

    expect(disabled).toEqual([true, true]);
  });

  it('is dismissed from its Cancel button', () => {
    const fixture = render();
    let dismissed = 0;
    fixture.componentInstance.dismiss.subscribe(() => (dismissed += 1));

    [...element(fixture).querySelectorAll<HTMLButtonElement>('button')]
      .find((button) => button.textContent?.trim() === 'Cancel')!
      .click();

    expect(dismissed).toBe(1);
  });
});
