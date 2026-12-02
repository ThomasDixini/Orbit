import { Component, computed, input, linkedSignal, output } from '@angular/core';
import { amountText, parseAmountCents } from '../../../../../core/finances/money';
import { fieldValue } from '../../../../../core/forms/field-value';
import { TranslatePipe } from '../../../../../core/i18n/translate.pipe';

/** A part the money can be moved to. */
export interface MoveTarget {
  readonly id: string;
  readonly name: string;
}

/**
 * Inline form to move what is left of a part's plan this month to another part: how much (up to what
 * is left) and where to.
 *
 * @example <app-part-move-form fromName="Leisure" [leftCents]="20000" [targets]="others()" (confirm)="move($event)" />
 */
@Component({
  selector: 'app-part-move-form',
  imports: [TranslatePipe],
  templateUrl: './part-move-form.html',
  styleUrl: './part-move-form.css',
})
export class PartMoveForm {
  readonly fromName = input.required<string>();
  /** What is left of the part's plan, in cents: the most that can be moved. */
  readonly leftCents = input.required<number>();
  readonly targets = input.required<readonly MoveTarget[]>();
  readonly confirm = output<{ toPartId: string; cents: number }>();
  readonly dismiss = output();

  // Linked so the form starts from everything that is left, and follows it when the left changes.
  protected readonly text = linkedSignal(() => amountText(this.leftCents()));
  protected readonly targetId = linkedSignal(() => this.targets()[0]?.id ?? '');
  protected readonly maxText = computed(() => amountText(this.leftCents()));
  private readonly cents = computed(() => parseAmountCents(this.text()));
  protected readonly isValid = computed(() => this.isAmountValid() && this.targetId() !== '');
  protected readonly hasError = computed(() => this.text().trim() !== '' && !this.isAmountValid());

  protected readonly valueOf = fieldValue;

  protected submit(event: Event): void {
    event.preventDefault();
    const cents = this.cents();
    if (!this.isValid() || cents === undefined) return;
    this.confirm.emit({ toPartId: this.targetId(), cents });
  }

  private isAmountValid(): boolean {
    const cents = this.cents();
    return cents !== undefined && cents > 0 && cents <= this.leftCents();
  }
}
