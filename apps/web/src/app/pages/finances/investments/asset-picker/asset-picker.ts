import { Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';

/** One investment the picker offers. */
export interface AssetOption {
  readonly id: string;
  readonly name: string;
  /** Nothing of it is held any more; its history can still be looked at. */
  readonly isSold: boolean;
}

/**
 * A dropdown of checkboxes to look at several investments together; with none checked, all of them are.
 * @example <app-asset-picker [options]="assets" [selected]="ids" (toggleAsset)="toggle($event)" (clearAssets)="clear()" />
 */
@Component({
  selector: 'app-asset-picker',
  imports: [TranslatePipe],
  host: { '(document:click)': 'closeWhenOutside($event)', '(keydown.escape)': 'close()' },
  templateUrl: './asset-picker.html',
  styleUrl: './asset-picker.css',
})
export class AssetPicker {
  readonly options = input.required<readonly AssetOption[]>();
  readonly selected = input.required<readonly string[]>();
  readonly toggleAsset = output<string>();
  readonly clearAssets = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly isOpen = signal(false);
  /** The name of the only asset checked; absent when none or several are. */
  protected readonly onlyName = computed(() => {
    const ids = this.selected();
    return ids.length === 1
      ? this.options().find((option) => option.id === ids[0])?.name
      : undefined;
  });

  protected toggleOpen(): void {
    this.isOpen.update((open) => !open);
  }

  protected close(): void {
    this.isOpen.set(false);
  }

  protected closeWhenOutside(event: MouseEvent): void {
    const target = event.target;
    if (target instanceof Node && this.host.nativeElement.contains(target)) return;
    this.close();
  }
}
