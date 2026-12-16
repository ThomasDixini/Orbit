import {
  MAX_ROTATION_STEPS,
  MAX_STEP_ROUTINES,
  MAX_STEP_WEEKS,
  RotationStep,
  RoutineRotation,
  mondayOf,
} from './routine-rotation';

/**
 * The rotation with one more week of a routine at the end. The first step starts the cycle on the
 * Monday of `today`'s week, so a new plan begins now.
 * @example withAddedStep(NO_ROTATION, 'normal', '2026-11-05') // { startsOn: '2026-11-02', steps: [{ routineIds: ['normal'], weeks: 1 }] }
 */
export function withAddedStep(
  rotation: RoutineRotation,
  routineId: string,
  today: string,
): RoutineRotation {
  if (rotation.steps.length >= MAX_ROTATION_STEPS) return rotation;
  const startsOn = rotation.steps.length === 0 ? mondayOf(today) : rotation.startsOn;
  return { startsOn, steps: [...rotation.steps, { routineIds: [routineId], weeks: 1 }] };
}

/**
 * The step following `routineId` in place of the routine at `slot`. A routine the step already
 * follows elsewhere swaps places with it, so the step never lists a routine twice.
 * @example withStepRoutine(rotation, 1, 0, 'intense')
 */
export function withStepRoutine(
  rotation: RoutineRotation,
  index: number,
  slot: number,
  routineId: string,
): RoutineRotation {
  return withStep(rotation, index, (step) => {
    const replaced = step.routineIds[slot];
    const routineIds = step.routineIds.map((id, position) => {
      if (position === slot) return routineId;
      return id === routineId ? replaced : id;
    });
    return { ...step, routineIds };
  });
}

/**
 * The step following one more routine, last in line for the weekdays it shares with the others.
 * Unchanged when the step already follows it or holds as many routines as a step may.
 * @example withAddedStepRoutine(rotation, 0, 'normal-weekend')
 */
export function withAddedStepRoutine(
  rotation: RoutineRotation,
  index: number,
  routineId: string,
): RoutineRotation {
  return withStep(rotation, index, (step) =>
    step.routineIds.includes(routineId) || step.routineIds.length >= MAX_STEP_ROUTINES
      ? step
      : { ...step, routineIds: [...step.routineIds, routineId] },
  );
}

/**
 * The step without the routine at `slot`. A step keeps at least one routine: remove the step instead.
 * @example withoutStepRoutine(rotation, 0, 1)
 */
export function withoutStepRoutine(
  rotation: RoutineRotation,
  index: number,
  slot: number,
): RoutineRotation {
  return withStep(rotation, index, (step) =>
    step.routineIds.length <= 1
      ? step
      : { ...step, routineIds: step.routineIds.filter((_, position) => position !== slot) },
  );
}

/**
 * The step lasting `weeks`, kept within 1 and the most a step may last.
 * @example withStepWeeks(rotation, 0, 2)
 */
export function withStepWeeks(
  rotation: RoutineRotation,
  index: number,
  weeks: number,
): RoutineRotation {
  const valid = Math.min(MAX_STEP_WEEKS, Math.max(1, Math.round(weeks)));
  return withStep(rotation, index, (step) => ({ ...step, weeks: valid }));
}

/** @example withoutStep(rotation, 2) */
export function withoutStep(rotation: RoutineRotation, index: number): RoutineRotation {
  return { ...rotation, steps: rotation.steps.filter((_, position) => position !== index) };
}

/**
 * The cycle starting on the Monday of the week `isoDay` is in.
 * @example withStart(rotation, '2026-11-18').startsOn // '2026-11-16'
 */
export function withStart(rotation: RoutineRotation, isoDay: string): RoutineRotation {
  return { ...rotation, startsOn: mondayOf(isoDay) };
}

/**
 * The rotation without a deleted routine, as the API leaves it: it leaves every step, and a step it
 * alone followed goes too.
 * @example withoutRoutine(rotation, 'light')
 */
export function withoutRoutine(rotation: RoutineRotation, routineId: string): RoutineRotation {
  const steps = rotation.steps
    .map((step) => ({ ...step, routineIds: step.routineIds.filter((id) => id !== routineId) }))
    .filter((step) => step.routineIds.length > 0);
  return { ...rotation, steps };
}

/**
 * Whether two rotations plan the same weeks, so there is nothing to save.
 * @example sameRotation(draft, saved) // false after an edit
 */
export function sameRotation(first: RoutineRotation, second: RoutineRotation): boolean {
  if (first.steps.length !== second.steps.length) return false;
  if (first.steps.length > 0 && first.startsOn !== second.startsOn) return false;
  return first.steps.every((step, index) => sameStep(step, second.steps[index]));
}

function sameStep(first: RotationStep, second: RotationStep): boolean {
  return (
    first.weeks === second.weeks &&
    first.routineIds.length === second.routineIds.length &&
    first.routineIds.every((id, slot) => id === second.routineIds[slot])
  );
}

function withStep(
  rotation: RoutineRotation,
  index: number,
  change: (step: RotationStep) => RotationStep,
): RoutineRotation {
  const steps = rotation.steps.map((step, position) => (position === index ? change(step) : step));
  return { ...rotation, steps };
}
