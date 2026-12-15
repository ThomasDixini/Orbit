import { Routine } from './routine';
import { Task } from './task';

/** The routine blocks of a day, told apart from the blocks of every routine. */
export interface DayBlocks {
  /** Blocks of the routine that applies that day. */
  readonly ofDay: ReadonlySet<string>;
  /** Blocks of every routine, so a task whose block was removed is told apart from one of another routine. */
  readonly known: ReadonlySet<string>;
}

/** No routine at all: every task runs as if it had no block. */
export const NO_DAY_BLOCKS: DayBlocks = { ofDay: new Set(), known: new Set() };

/**
 * The blocks of the routine that applies on a day, among the blocks of every routine.
 * @example dayBlocks(routines, weekdays).ofDay.has('breakfast') // true
 */
export function dayBlocks(
  routines: readonly Routine[],
  dayRoutine: Routine | undefined,
): DayBlocks {
  return {
    ofDay: new Set(dayRoutine?.blocks.map((block) => block.id) ?? []),
    known: new Set(routines.flatMap((routine) => routine.blocks.map((block) => block.id))),
  };
}

/**
 * Whether a task's block runs on the day: always for a task with no block, or whose block no routine
 * has any more (it then shows like any other task instead of disappearing).
 * @example runsOnDayBlocks({ ...task, blockId: 'weekend-breakfast' }, weekdayBlocks) // false
 */
export function runsOnDayBlocks(task: Pick<Task, 'blockId'>, blocks: DayBlocks): boolean {
  return !isLinkedToKnownBlock(task, blocks) || blocks.ofDay.has(task.blockId ?? '');
}

/**
 * Whether a task belongs to a block that some routine still has.
 * @example isLinkedToKnownBlock({ blockId: 'breakfast' }, blocks) // true
 */
export function isLinkedToKnownBlock(task: Pick<Task, 'blockId'>, blocks: DayBlocks): boolean {
  return task.blockId !== undefined && blocks.known.has(task.blockId);
}
