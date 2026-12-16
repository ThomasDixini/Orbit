import { Goal, GoalWeekTarget } from './goal';
import { RoutineRotation, rotationWeek } from './routine-rotation';

/**
 * Whether a goal can have a target per kind of week: only one counted week by week, since a kind of
 * week is a week of the rotation.
 * @example takesWeekTargets({ type: 'frequency', period: 'weekly' }) // true
 */
export function takesWeekTargets(goal: Pick<Goal, 'type' | 'period'>): boolean {
  return goal.type === 'frequency' && goal.period === 'weekly';
}

/**
 * The target that applies in the week of a day: the one set for the first routine the rotation follows
 * that week, or the goal's own target when none is set or the rotation is off.
 * @example weekTargetOf(drawing, rotation, '2026-11-16') // 0 in an "Intense" week
 */
export function weekTargetOf(goal: Goal, rotation: RoutineRotation, isoDay: string): number {
  const targets = goal.weekTargets ?? [];
  if (targets.length === 0 || !takesWeekTargets(goal)) return goal.target;
  const routineIds = rotationWeek(rotation, isoDay)?.routineIds ?? [];
  const match = routineIds
    .map((routineId) => targets.find((target) => target.routineId === routineId))
    .find((target) => target !== undefined);
  return match?.target ?? goal.target;
}

/**
 * The goal as it stands in the week of a day: its target replaced by that week's.
 * @example inWeekOf(drawing, rotation, '2026-11-23').target // 2 in a "Light" week
 */
export function inWeekOf(goal: Goal, rotation: RoutineRotation, isoDay: string): Goal {
  const target = weekTargetOf(goal, rotation, isoDay);
  return target === goal.target ? goal : { ...goal, target };
}

/**
 * The routines that name the kinds of week, in rotation order: the first routine of each step, once.
 * @example weekKindIds(rotation) // ['normal', 'intense', 'light']
 */
export function weekKindIds(rotation: RoutineRotation): string[] {
  return [...new Set(rotation.steps.map((step) => step.routineIds[0]))];
}

/**
 * The targets with one kind of week set to a count, or taken out (back to the usual target) when the
 * count is undefined. A kind set for the first time goes last.
 * @example withWeekTarget([], 'light', 2) // [{ routineId: 'light', target: 2 }]
 */
export function withWeekTarget(
  targets: readonly GoalWeekTarget[],
  routineId: string,
  count: number | undefined,
): GoalWeekTarget[] {
  if (count === undefined) return targets.filter((target) => target.routineId !== routineId);
  if (!targets.some((target) => target.routineId === routineId)) {
    return [...targets, { routineId, target: count }];
  }
  return targets.map((target) =>
    target.routineId === routineId ? { routineId, target: count } : target,
  );
}
