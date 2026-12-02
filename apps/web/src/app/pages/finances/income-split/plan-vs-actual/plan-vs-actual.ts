import { Component, LOCALE_ID, computed, inject, input, output, signal } from '@angular/core';
import {
  IncomeSplitMove,
  PartProgress,
  SPLIT_COLORS,
} from '../../../../core/finances/income-split';
import { formatMoney } from '../../../../core/finances/money';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { MoveTarget, PartMoveForm } from './part-move-form/part-move-form';

const WHOLE = 100;

/** One bar of the comparison. */
interface ProgressRow {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly status: string;
  readonly isOver: boolean;
  readonly fill: number;
  readonly spent: string;
  readonly planned: string;
  /** What is left of the plan, written out; undefined when nothing is. */
  readonly left: string | undefined;
  readonly leftCents: number;
  /** What moves added to or took from the plan, written out with its sign; undefined when none. */
  readonly moved: string | undefined;
}

/** One move of the month, written out. */
interface MoveRow {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly amount: string;
}

/**
 * Each part's month so far: what the expenses of its categories used of what was planned. What is
 * left of a part can be moved to another one for this month, without changing the split.
 */
@Component({
  selector: 'app-plan-vs-actual',
  imports: [TranslatePipe, PartMoveForm],
  templateUrl: './plan-vs-actual.html',
  styleUrl: './plan-vs-actual.css',
})
export class PlanVsActual {
  readonly progress = input.required<readonly PartProgress[]>();
  /** The month spelled out, with its year (e.g. "November 2026"). */
  readonly monthTitle = input.required<string>();
  /** The moves of this month between parts. */
  readonly moves = input<readonly IncomeSplitMove[]>([]);
  /** Whether money can be moved now: not while the split on screen has changes the API has not seen. */
  readonly canMove = input(true);
  /** Whether the last move or undo could not be stored. */
  readonly moveFailed = input(false);
  readonly move = output<{ fromPartId: string; toPartId: string; cents: number }>();
  readonly undoMove = output<string>();

  private readonly locale = inject(LOCALE_ID);
  /** The part whose move form is open. */
  protected readonly movingFrom = signal<string | undefined>(undefined);

  protected readonly rows = computed<ProgressRow[]>(() =>
    this.progress().map((item) => this.rowOf(item)),
  );
  protected readonly moveRows = computed<MoveRow[]>(() => {
    const names = new Map(this.progress().map((item) => [item.part.id, item.part.name]));
    return this.moves().map((move) => ({
      id: move.id,
      from: names.get(move.fromPartId) ?? move.fromPartId,
      to: names.get(move.toPartId) ?? move.toPartId,
      amount: this.money(move.amountCents),
    }));
  });
  protected readonly canMoveFromAny = computed(() => this.canMove() && this.progress().length > 1);

  protected toggleMove(partId: string): void {
    this.movingFrom.update((open) => (open === partId ? undefined : partId));
  }

  protected targetsFor(partId: string): MoveTarget[] {
    return this.progress()
      .filter((item) => item.part.id !== partId)
      .map((item) => ({ id: item.part.id, name: item.part.name }));
  }

  protected confirmMove(fromPartId: string, target: { toPartId: string; cents: number }): void {
    this.move.emit({ fromPartId, toPartId: target.toPartId, cents: target.cents });
    this.movingFrom.set(undefined);
  }

  private rowOf(item: PartProgress): ProgressRow {
    return {
      id: item.part.id,
      name: item.part.name,
      color: SPLIT_COLORS[item.part.color].hex,
      status:
        item.overCents > 0 ? `Over by ${this.money(item.overCents)}` : `${item.usedPercent}% used`,
      isOver: item.overCents > 0,
      fill: Math.min(WHOLE, item.usedPercent),
      spent: this.money(item.spentCents),
      planned: this.money(item.plannedCents),
      left: item.leftCents > 0 ? this.money(item.leftCents) : undefined,
      leftCents: item.leftCents,
      moved: this.movedLabel(item.movedCents),
    };
  }

  private movedLabel(movedCents: number): string | undefined {
    if (movedCents === 0) return undefined;
    const amount = this.money(Math.abs(movedCents));
    return movedCents > 0 ? `+${amount} moved in` : `−${amount} moved out`;
  }

  private money(cents: number): string {
    return formatMoney(cents, this.locale);
  }
}
