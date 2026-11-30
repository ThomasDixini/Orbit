import { Component, computed, input, model } from '@angular/core';
import { TranslatePipe } from '../../core/i18n/translate.pipe';

/** One ready-made color the picker offers. */
export interface ColorSwatch {
  /** `#RRGGBB`, upper case. */
  readonly color: string;
  readonly label: string;
}

/**
 * Ready-made colors plus a free choice through the browser's own color dialog.
 * @example <app-color-picker [swatches]="swatches" [(color)]="draftColor" />
 */
@Component({
  selector: 'app-color-picker',
  imports: [TranslatePipe],
  templateUrl: './color-picker.html',
  styleUrl: './color-picker.css',
})
export class ColorPicker {
  readonly swatches = input.required<readonly ColorSwatch[]>();
  /** `#RRGGBB`; a color chosen here is always upper case, as the API stores it. */
  readonly color = model.required<string>();

  protected readonly isCustom = computed(() =>
    this.swatches().every((swatch) => swatch.color !== this.color().toUpperCase()),
  );
  /** The native color input only accepts lower case. */
  protected readonly inputValue = computed(() => this.color().toLowerCase());

  protected pick(color: string): void {
    this.color.set(color.toUpperCase());
  }

  protected pickCustom(event: Event): void {
    this.pick((event.target as HTMLInputElement).value);
  }
}
