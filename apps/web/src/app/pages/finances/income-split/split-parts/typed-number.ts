import { Directive, ElementRef, effect, inject, input } from '@angular/core';

/**
 * The value of a number field that is also typed into. Unlike `[value]`, it leaves a focused field
 * alone while it already says that number or is halfway through one: a number field reads as empty at
 * "14.", and a render landing then would wipe the point.
 * @example <input type="number" [appTypedNumber]="part.percent" />
 */
@Directive({ selector: 'input[appTypedNumber]' })
export class TypedNumber {
  readonly appTypedNumber = input.required<number>();

  private readonly field = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;

  constructor() {
    effect(() => this.show(this.appTypedNumber()));
  }

  private show(value: number): void {
    if (this.isBeingTyped(value)) return;
    this.field.value = String(value);
  }

  private isBeingTyped(value: number): boolean {
    if (this.field.ownerDocument.activeElement !== this.field) return false;
    return this.field.value === '' || Number(this.field.value) === value;
  }
}
