import { Component, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { fieldValue } from '../../../core/forms/field-value';
import { LoadFailed } from '../../../components/load-failed/load-failed';
import { PageHeading } from '../../../components/page-heading/page-heading';
import { IdGenerator } from '../../../core/ids/id-generator';
import { findCategory } from '../../../core/routines/category';
import {
  MAX_ROUTINE_NAME_LENGTH,
  Routine,
  RoutineBlock,
  WEEKDAY_LABELS,
  blockWeekdays,
  blocksInDayOrder,
  weekdaysLabel,
} from '../../../core/routines/routine';
import { RoutineRotationStore } from '../../../core/routines/routine-rotation-store';
import { DayClash, dayClashes } from '../../../core/routines/routine-schedule';
import {
  BlockChanges,
  appendBlock,
  duplicateRoutine,
  newRoutine,
  removeBlock,
  toggleBlockDay,
  toggleDay,
  updateBlock,
} from '../../../core/routines/routine-edits';
import { RoutinesStore } from '../../../core/routines/routines-store';
import { tasksOfBlock } from '../../../core/routines/task';
import { TasksStore } from '../../../core/routines/tasks-store';
import { BlockTasks } from './block-tasks/block-tasks';
import { RoutinePartition } from './routine-partition/routine-partition';
import { RoutineSummary } from './routine-summary/routine-summary';
import { RotationPlan } from './rotation-plan/rotation-plan';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { Translator } from '../../../core/i18n/translator';

const UNCATEGORIZED_COLOR = '#8A8A94';
const COPY_NAME = '{name} (copy)';

type SaveState = 'idle' | 'saving' | 'saved' | 'failed' | 'delete-failed';

const SAVE_STATE_MESSAGES: Readonly<Record<SaveState, string>> = {
  idle: '',
  saving: 'Saving…',
  saved: 'All changes saved',
  // The notice at the bottom of the screen gives the reason, e.g. a block category that is gone.
  failed: "Couldn't save the routine. Fix what the message below says, then try again.",
  'delete-failed': "Couldn't delete the routine. Try again.",
};

const CLASH_LOST =
  '"{name}" also runs on {days} and is the one used on those days. To alternate them by week, add both to the rotation plan.';
const CLASH_WON =
  '"{name}" also runs on {days}; this routine is the one used on those days. To alternate them by week, add both to the rotation plan.';
const STEP_CLASH_LOST =
  '"{name}" also runs on {days} in the same weeks of the rotation plan and comes first there, so it is the one used on those days.';
const STEP_CLASH_WON =
  '"{name}" also runs on {days} in the same weeks of the rotation plan; this routine comes first there, so it is the one used on those days.';

/** Lets the user pick a day template, its weekdays and hours, and split the day into blocks. */
@Component({
  selector: 'app-routine-editor',
  imports: [
    TranslatePipe,
    PageHeading,
    RoutinePartition,
    RoutineSummary,
    RotationPlan,
    LoadFailed,
    BlockTasks,
  ],
  templateUrl: './routine-editor.html',
  styleUrl: './routine-editor.css',
})
export class RoutineEditor {
  private readonly store = inject(RoutinesStore);
  private readonly rotationStore = inject(RoutineRotationStore);
  private readonly tasksStore = inject(TasksStore);
  private readonly ids = inject(IdGenerator);
  private readonly translator = inject(Translator);
  private readonly injector = inject(Injector);
  /** Unsaved edits per routine id, so switching templates keeps them until "Save routine". */
  private readonly edits = signal<ReadonlyMap<string, Routine>>(new Map());
  private readonly selectedId = signal<string | undefined>(undefined);
  private readonly saveState = signal<SaveState>('idle');

  protected readonly weekdayLabels = WEEKDAY_LABELS;
  protected readonly categories = this.store.categories;
  protected readonly isLoaded = this.store.isLoaded;
  protected readonly hasLoadFailed = this.store.hasLoadFailed;
  /** Stored routines with their unsaved edits, then routines created here and not saved yet. */
  protected readonly routines = computed(() => {
    const stored = this.store.routines();
    const storedIds = new Set(stored.map((routine) => routine.id));
    const created = [...this.edits().values()].filter((routine) => !storedIds.has(routine.id));
    return [...stored.map((routine) => this.edits().get(routine.id) ?? routine), ...created];
  });
  protected readonly draft = computed(
    () => this.routines().find((routine) => routine.id === this.selectedId()) ?? this.routines()[0],
  );
  protected readonly hasChanges = computed(() => this.edits().has(this.draft()?.id ?? ''));
  protected readonly isSaving = computed(() => this.saveState() === 'saving');
  protected readonly hasSaveFailed = computed(() => this.saveState().endsWith('failed'));
  /** Deleting asks first, since a routine and its blocks cannot be brought back. */
  protected readonly isConfirmingDelete = signal(false);
  protected readonly saveMessage = computed(() =>
    this.hasChanges() && this.saveState() === 'idle'
      ? 'Unsaved changes'
      : SAVE_STATE_MESSAGES[this.saveState()],
  );
  /** Other routines that claim some of the draft's weekdays in the same weeks. */
  protected readonly clashes = computed(() => {
    const draft = this.draft();
    if (draft === undefined) return [];
    return dayClashes(this.routines(), this.rotationStore.rotation(), draft).map((clash) => ({
      name: clash.routine.name,
      days: weekdaysLabel(clash.days),
      message: clashMessage(clash),
    }));
  });
  /** Row order kept while a start time is being typed, so the row does not move mid-edit. */
  private readonly heldOrder = signal<readonly string[] | undefined>(undefined);
  protected readonly rows = computed(() =>
    this.orderedBlocks().map((block) => ({
      block,
      dotColor: findCategory(this.categories(), block.categoryId)?.color ?? UNCATEGORIZED_COLOR,
      taskCount: this.taskCountOf(block),
      days: blockWeekdays(block, this.draft() ?? { days: [] }),
    })),
  );
  /** The block whose tasks are open under its row; one at a time keeps the list readable. */
  protected readonly tasksBlockId = signal<string | undefined>(undefined);

  protected toggleBlockTasks(blockId: string): void {
    this.tasksBlockId.update((open) => (open === blockId ? undefined : blockId));
  }

  private taskCountOf(block: RoutineBlock): number {
    return tasksOfBlock(this.tasksStore.tasks(), block.id).length;
  }

  protected reload(): void {
    this.store.reload();
  }

  protected selectRoutine(routineId: string | undefined): void {
    this.selectedId.set(routineId);
    this.saveState.set('idle');
    this.isConfirmingDelete.set(false);
  }

  /**
   * Deletes the selected routine after the user confirmed. A routine created here and never
   * saved only exists as a draft, so dropping the draft is enough.
   */
  protected async deleteRoutine(): Promise<void> {
    const draft = this.draft();
    if (draft === undefined) return;
    this.isConfirmingDelete.set(false);
    const isStored = this.store.routines().some((routine) => routine.id === draft.id);
    if (isStored && !(await this.store.deleteRoutine(draft.id))) {
      this.saveState.set('delete-failed');
      return;
    }
    this.rotationStore.forgetRoutine(draft.id);
    this.dropEdit(draft.id);
    this.selectRoutine(undefined);
  }

  /** Opens a blank routine as an unsaved draft; it is stored on "Save routine". */
  protected createRoutine(): void {
    this.openDraft(newRoutine(this.ids.next()));
  }

  /** Opens a copy of what is on screen, unsaved edits included, as another unsaved draft. */
  protected duplicate(): void {
    const draft = this.draft();
    if (draft === undefined) return;
    const name = this.copyName(draft.name || this.translator.translate('Untitled'));
    this.openDraft(duplicateRoutine(draft, name, () => this.ids.next()));
  }

  protected rename(name: string): void {
    this.edit((routine) => ({ ...routine, name }));
  }

  protected toggleWeekday(day: number): void {
    this.edit((routine) => toggleDay(routine, day));
  }

  /** A cleared time field reports an empty value; keeping the previous time avoids an invalid routine. */
  protected setHour(edge: 'start' | 'end', clock: string): void {
    if (clock === '') return;
    this.edit((routine) => ({ ...routine, [edge]: clock }));
  }

  protected holdOrder(): void {
    this.heldOrder.set(this.rows().map((row) => row.block.id));
  }

  /** Moving a row can drop the focus the user just gave another field, so it is given back. */
  protected releaseOrder({ relatedTarget }: FocusEvent): void {
    this.heldOrder.set(undefined);
    if (!(relatedTarget instanceof HTMLElement)) return;
    afterNextRender(() => relatedTarget.focus(), { injector: this.injector });
  }

  protected changeBlockTime(blockId: string, edge: 'start' | 'end', clock: string): void {
    if (clock === '') return;
    this.changeBlock(blockId, { [edge]: clock });
  }

  protected changeBlock(blockId: string, changes: BlockChanges): void {
    this.edit((routine) => updateBlock(routine, blockId, changes));
  }

  /** Whether the block's own days can be picked: a routine of a single day leaves nothing to choose. */
  protected readonly canPickBlockDays = computed(() => (this.draft()?.days.length ?? 0) > 1);

  protected toggleBlockWeekday(blockId: string, day: number): void {
    this.edit((routine) => toggleBlockDay(routine, blockId, day));
  }

  protected changeBlockCategory(blockId: string, categoryId: string): void {
    this.changeBlock(blockId, { categoryId: categoryId === '' ? undefined : categoryId });
  }

  protected deleteBlock(blockId: string): void {
    this.edit((routine) => removeBlock(routine, blockId));
  }

  protected addBlock(): void {
    this.edit((routine) => appendBlock(routine, this.ids.next()));
  }

  protected async save(): Promise<void> {
    const draft = this.draft();
    if (draft === undefined || !this.hasChanges()) return;
    this.saveState.set('saving');
    const isSaved = await this.store.saveRoutine(draft);
    if (!isSaved) {
      this.saveState.set('failed');
      return;
    }
    this.dropEditIfUnchanged(draft);
    this.saveState.set(this.hasChanges() ? 'idle' : 'saved');
  }

  protected readonly valueOf = fieldValue;

  private orderedBlocks(): RoutineBlock[] {
    const draft = this.draft();
    if (draft === undefined) return [];
    const blocks = blocksInDayOrder(draft);
    const held = this.heldOrder();
    if (held === undefined) return blocks;
    return blocks.sort((first, second) => held.indexOf(first.id) - held.indexOf(second.id));
  }

  private openDraft(routine: Routine): void {
    this.edits.update((edits) => new Map(edits).set(routine.id, routine));
    this.selectRoutine(routine.id);
  }

  /** Shortens the original name, never the suffix, so the copy still fits and is told apart. */
  private copyName(original: string): string {
    const suffixLength = this.translator.translate(COPY_NAME, { name: '' }).length;
    const name = original.slice(0, MAX_ROUTINE_NAME_LENGTH - suffixLength).trimEnd();
    return this.translator.translate(COPY_NAME, { name });
  }

  private edit(change: (routine: Routine) => Routine): void {
    const draft = this.draft();
    if (draft === undefined) return;
    const edited = change(draft);
    this.edits.update((edits) => new Map(edits).set(edited.id, edited));
    this.saveState.set('idle');
  }

  /** Edits made while the request was in flight stay as unsaved changes. */
  private dropEditIfUnchanged(saved: Routine): void {
    if (this.edits().get(saved.id) === saved) this.dropEdit(saved.id);
  }

  private dropEdit(routineId: string): void {
    this.edits.update((edits) => {
      const remaining = new Map(edits);
      remaining.delete(routineId);
      return remaining;
    });
  }
}

/**
 * What the editor says about another routine sharing the draft's weekdays: who is used on those days,
 * and, unless one step of the rotation already follows both, how to alternate them by week.
 * @example clashMessage({ routine, days: [5], winsTheDays: true, inSameStep: false }) // CLASH_LOST
 */
function clashMessage(clash: DayClash): string {
  if (clash.inSameStep) return clash.winsTheDays ? STEP_CLASH_LOST : STEP_CLASH_WON;
  return clash.winsTheDays ? CLASH_LOST : CLASH_WON;
}
