import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TypedNumber } from './typed-number';

@Component({
  imports: [TypedNumber],
  template: '<input type="number" [appTypedNumber]="value()" />',
})
class Host {
  readonly value = signal(14);
}

function render(): { fixture: ComponentFixture<Host>; field: HTMLInputElement } {
  const fixture = TestBed.createComponent(Host);
  document.body.append(fixture.nativeElement as HTMLElement);
  fixture.detectChanges();
  return { fixture, field: (fixture.nativeElement as HTMLElement).querySelector('input')! };
}

function change(fixture: ComponentFixture<Host>, value: number): void {
  fixture.componentInstance.value.set(value);
  fixture.detectChanges();
}

describe('TypedNumber', () => {
  afterEach(() => document.body.replaceChildren());

  it('shows the number, and the next one', () => {
    const { fixture, field } = render();
    const first = field.value;

    change(fixture, 20);

    expect([first, field.value]).toEqual(['14', '20']);
  });

  it('leaves a focused field that is halfway typed alone', () => {
    const { fixture, field } = render();
    field.focus();
    field.value = '';

    change(fixture, 1);

    expect(field.value).toBe('');
  });

  it('corrects a focused field that says another number', () => {
    const { fixture, field } = render();
    field.focus();
    field.value = '150';

    change(fixture, 100);

    expect(field.value).toBe('100');
  });
});
