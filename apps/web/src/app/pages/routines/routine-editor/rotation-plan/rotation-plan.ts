import { Component, computed, inject, signal } from '@angular/core';
import { Clock } from '../../../../core/calendar/clock';
import { isoDate } from '../../../../core/calendar/date-label';
import { fieldValue } from '../../../../core/forms/field-value';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  MAX_ROTATION_STEPS,
  MAX_STEP_ROUTINES,
  MAX_STEP_WEEKS,
  RotationStep,
  RoutineRotation,
  StepWeeks,
  rotationWeek,
  stepWeeks,
} from '../../../../core/routines/routine-rotation';
import { RoutineRotationStore } from '../../../../core/routines/routine-rotation-store';
import { RoutinesStore } from '../../../../core/routines/routines-store';
import {
  sameRotation,
  withAddedStep,
  withAddedStepRoutine,
  withStart,
  withStepRoutine,
  withStepWeeks,
  withoutStep,
  withoutStepRoutine,
} from '../../../../core/routines/rotation-edits';
import { Routine } from '../../../../core/routines/routine';

type SaveState = 'idle' | 'saving' | 'saved' | 'failed';

const SAVE_STATE_MESSAGES: Readonly<Record<SaveState, string>> = {
  idle: '',
  saving: 'Saving…',
  saved: 'Rotation saved',
  failed: "Couldn't save the rotation. Fix what the message below says, then try again.",
};

/**
 * Plans which routines are followed week by week (e.g. two weeks of "Normal", one of "Intense", one of
 * "Light"), as a cycle that starts over after its last step. A step may follow several routines, such
 * as one for weekdays and one for the weekend. Edits stay here until "Save plan".
 */
@Component({
  selector: 'app-rotation-plan',
  imports: [TranslatePipe],
  templateUrl: './rotation-plan.html',
  styleUrl: './rotation-plan.css',
})
export class RotationPlan {
  private readonly routinesStore = inject(RoutinesStore);
  private readonly rotationStore = inject(RoutineRotationStore);
  private readonly clock = inject(Clock);
  /** The unsaved plan, if anything was changed since the last save. */
  private readonly edited = signal<RoutineRotation | undefined>(undefined);
  private readonly saveState = signal<SaveState>('idle');

  protected readonly maxWeeks = MAX_STEP_WEEKS;
  /** Only stored routines can be planned: the API rejects a rotation of an unsaved one. */
  protected readonly routines = this.routinesStore.routines;
  protected readonly draft = computed(() => this.edited() ?? this.rotationStore.rotation());
  protected readonly hasChanges = computed(
    () => !sameRotation(this.draft(), this.rotationStore.rotation()),
  );
  protected readonly isSaving = computed(() => this.saveState() === 'saving');
  protected readonly hasSaveFailed = computed(() => this.saveState() === 'failed');
  protected readonly canAddStep = computed(
    () => this.routines().length > 0 && this.draft().steps.length < MAX_ROTATION_STEPS,
  );
  protected readonly saveMessage = computed(() =>
    this.hasChanges() && this.saveState() === 'idle'
      ? 'Unsaved changes'
      : SAVE_STATE_MESSAGES[this.saveState()],
  );
  protected readonly rows = computed(() => {
    const weeks = stepWeeks(this.draft());
    return this.draft().steps.map((step, index) => ({
      index,
      step,
      weeksLabel: weeksLabel(weeks[index]),
      canAddRoutine: nextRoutineFor(step, this.routines()) !== undefined,
    }));
  });
  /** Where this week falls in the plan on screen, and the routines it follows. */
  protected readonly thisWeek = computed(() => {
    const week = rotationWeek(this.draft(), this.today());
    if (week === undefined) return undefined;
    const names = week.routineIds
      .map((id) => this.routines().find((candidate) => candidate.id === id)?.name)
      .filter((name): name is string => name !== undefined);
    return names.length > 0 ? { ...week, name: names.join(' + ') } : undefined;
  });

  protected readonly valueOf = fieldValue;

  protected addStep(): void {
    const firstRoutine = this.routines()[0];
    if (firstRoutine === undefined) return;
    this.edit((rotation) => withAddedStep(rotation, firstRoutine.id, this.today()));
  }

  protected setRoutine(index: number, slot: number, routineId: string): void {
    this.edit((rotation) => withStepRoutine(rotation, index, slot, routineId));
  }

  /** Adds the first saved routine the step does not follow yet. */
  protected addRoutine(index: number): void {
    const next = nextRoutineFor(this.draft().steps[index], this.routines());
    if (next === undefined) return;
    this.edit((rotation) => withAddedStepRoutine(rotation, index, next.id));
  }

  protected removeRoutine(index: number, slot: number): void {
    this.edit((rotation) => withoutStepRoutine(rotation, index, slot));
  }

  protected routineName(routineId: string): string {
    return this.routines().find((routine) => routine.id === routineId)?.name ?? '';
  }

  /** A cleared or non-numeric field keeps the previous length, so the plan never goes invalid. */
  protected setWeeks(index: number, value: string): void {
    const weeks = Number(value);
    if (value === '' || !Number.isFinite(weeks)) return;
    this.edit((rotation) => withStepWeeks(rotation, index, weeks));
  }

  protected removeStep(index: number): void {
    this.edit((rotation) => withoutStep(rotation, index));
  }

  /** A cleared date field keeps the previous start. */
  protected setStart(isoDay: string): void {
    if (isoDay === '') return;
    this.edit((rotation) => withStart(rotation, isoDay));
  }

  protected async save(): Promise<void> {
    const draft = this.draft();
    if (!this.hasChanges()) return;
    this.saveState.set('saving');
    const isSaved = await this.rotationStore.save(draft);
    if (!isSaved) {
      this.saveState.set('failed');
      return;
    }
    // Edits made while the request was in flight stay as unsaved changes.
    if (this.edited() === draft) this.edited.set(undefined);
    this.saveState.set(this.hasChanges() ? 'idle' : 'saved');
  }

  private edit(change: (rotation: RoutineRotation) => RoutineRotation): void {
    this.edited.set(change(this.draft()));
    this.saveState.set('idle');
  }

  private today(): string {
    return isoDate(this.clock.now());
  }
}

/**
 * The routine "Add routine" would give a step: the first saved one it does not follow yet, while it
 * may still follow more.
 * @example nextRoutineFor({ routineIds: ['normal'], weeks: 2 }, [normal, weekend])?.id // 'weekend'
 */
function nextRoutineFor(step: RotationStep, routines: readonly Routine[]): Routine | undefined {
  if (step.routineIds.length >= MAX_STEP_ROUTINES) return undefined;
  return routines.find((routine) => !step.routineIds.includes(routine.id));
}

/**
 * The weeks of the cycle a step covers, as shown next to it.
 * @example weeksLabel({ from: 1, to: 2 }) // 'Weeks 1–2'
 */
function weeksLabel(weeks: StepWeeks): string {
  return weeks.from === weeks.to ? `Week ${weeks.from}` : `Weeks ${weeks.from}–${weeks.to}`;
}
