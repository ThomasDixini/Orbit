import { Directive, ElementRef, effect, inject, input } from '@angular/core';

/**
 * The text of a field that is also typed into. Unlike `[value]`, it never writes over a focused field:
 * what the person is typing ("399.8") would otherwise be rewritten ("399.80") under their cursor. The
 * text they leave behind is set by whoever handles the field's change event.
 * @example <input type="text" [appTypedText]="row.amount" />
 */
@Directive({ selector: 'input[appTypedText]' })
export class TypedText {
  readonly appTypedText = input.required<string>();

  private readonly field = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;

  constructor() {
    effect(() => this.show(this.appTypedText()));
  }

  private show(text: string): void {
    if (this.field.ownerDocument.activeElement === this.field) return;
    this.field.value = text;
  }
}
