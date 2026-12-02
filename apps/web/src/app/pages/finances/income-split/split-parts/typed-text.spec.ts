import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TypedText } from './typed-text';

@Component({
  imports: [TypedText],
  template: '<input type="text" [appTypedText]="text()" />',
})
class Host {
  readonly text = signal('399.86');
}

function render(): { fixture: ComponentFixture<Host>; field: HTMLInputElement } {
  const fixture = TestBed.createComponent(Host);
  document.body.append(fixture.nativeElement as HTMLElement);
  fixture.detectChanges();
  return { fixture, field: (fixture.nativeElement as HTMLElement).querySelector('input')! };
}

function change(fixture: ComponentFixture<Host>, text: string): void {
  fixture.componentInstance.text.set(text);
  fixture.detectChanges();
}

describe('TypedText', () => {
  afterEach(() => document.body.replaceChildren());

  it('shows the text, and the next one while the field is not being typed in', () => {
    const { fixture, field } = render();
    const first = field.value;

    change(fixture, '400.00');

    expect([first, field.value]).toEqual(['399.86', '400.00']);
  });

  it('leaves a focused field alone, whatever it says', () => {
    const { fixture, field } = render();
    field.focus();
    field.value = '399.8';

    change(fixture, '399.80');

    expect(field.value).toBe('399.8');
  });
});
