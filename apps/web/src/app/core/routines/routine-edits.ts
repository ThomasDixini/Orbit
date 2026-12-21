import { formatClock, toMinutes } from '../calendar/time-of-day';
import { MINUTES_PER_DAY, dayPieces, routineSpan } from './day-clock';
import { SINGLE_LANE, maxLanes, pieceLanes } from './day-lanes';
import { Routine, RoutineBlock, blockWeekdays } from './routine';

/** Length given to a freshly added block. */
const NEW_BLOCK_MINUTES = 60;

export type BlockChanges = Partial<Omit<RoutineBlock, 'id'>>;

/**
 * Where a block (or one piece of a block wrapping around a 24-hour day) sits on the horizontal
 * partition bar: `left`/`width` in percent of the routine day, `top`/`height` in percent of the
 * bar so overlapping blocks stack in lanes.
 */
export interface PartitionSegment {
  readonly block: RoutineBlock;
  /** Unique per segment; a wrapping block yields two segments. */
  readonly key: string;
  readonly left: number;
  readonly width: number;
  readonly top: number;
  readonly height: number;
}

/**
 * A blank routine for the "New routine" button: a working day with no blocks, applying to
 * no weekday until the user picks some, so it never takes over a day another routine owns.
 * @example newRoutine('3f2b7c1e').name // 'New routine'
 */
export function newRoutine(routineId: string): Routine {
  return { id: routineId, name: 'New routine', days: [], start: '08:00', end: '17:00', blocks: [] };
}

/**
 * A copy of a routine's hours and blocks under new ids, so neither the routine nor its history is
 * shared with the original. Like a new routine it applies to no weekday until the user picks some.
 * @example duplicateRoutine(weekdays, 'Intense', () => ids.next()).blocks.length // 4
 */
export function duplicateRoutine(routine: Routine, name: string, nextId: () => string): Routine {
  const blocks = routine.blocks.map((block) => ({ ...block, id: nextId() }));
  return { ...routine, id: nextId(), name, days: [], blocks };
}

/**
 * Adds the weekday when missing, removes it when present.
 * @example toggleDay(weekdays, 5).days // [0, 1, 2, 3, 4, 5]
 */
export function toggleDay(routine: Routine, day: number): Routine {
  const days = routine.days.includes(day)
    ? routine.days.filter((current) => current !== day)
    : [...routine.days, day];
  return { ...routine, days };
}

/**
 * Applies changes to one block, leaving the others untouched.
 * @example updateBlock(weekdays, 'lunch', { end: '14:00' })
 */
export function updateBlock(routine: Routine, blockId: string, changes: BlockChanges): Routine {
  const blocks = routine.blocks.map((block) =>
    block.id === blockId ? { ...block, ...changes } : block,
  );
  return { ...routine, blocks };
}

/**
 * Adds a weekday to the block's own days, or removes it. A block with every day of its routine selected
 * stores none (the default), and the last day cannot be removed: a block that never runs is a delete.
 * @example toggleBlockDay(normal, 'drawing', 1).blocks[0].days // [0, 1, 2, 4]
 */
export function toggleBlockDay(routine: Routine, blockId: string, day: number): Routine {
  const block = routine.blocks.find((candidate) => candidate.id === blockId);
  if (block === undefined) return routine;
  const current = blockWeekdays(block, routine);
  const next = current.includes(day)
    ? current.filter((candidate) => candidate !== day)
    : routine.days.filter((candidate) => candidate === day || current.includes(candidate));
  if (next.length === 0) return routine;
  return updateBlock(routine, blockId, { days: next.length === routine.days.length ? [] : next });
}

/**
 * Drops a block from the routine.
 * @example removeBlock(weekdays, 'lunch').blocks.length // 3
 */
export function removeBlock(routine: Routine, blockId: string): Routine {
  return { ...routine, blocks: routine.blocks.filter((block) => block.id !== blockId) };
}

/**
 * Appends a one-hour block starting where the latest block in the day ends.
 * @example appendBlock(weekdays, 'block-9').blocks.at(-1)?.start // '17:00'
 */
export function appendBlock(routine: Routine, blockId: string): Routine {
  const lastEnd = dayPieces(routine).reduce((latest, piece) => Math.max(latest, piece.end), 0);
  const start = (toMinutes(routine.start) + lastEnd) % MINUTES_PER_DAY;
  const block: RoutineBlock = {
    id: blockId,
    name: 'New block',
    start: formatClock(start),
    end: formatClock((start + NEW_BLOCK_MINUTES) % MINUTES_PER_DAY),
  };
  return { ...routine, blocks: [...routine.blocks, block] };
}

/**
 * Blocks laid out on the partition bar; blocks outside the routine day are left out.
 * @example partitionSegments(weekdays)[0] // { block: work, key: 'work#0', left: 0, width: 44.44, top: 0, height: 100 }
 */
export function partitionSegments(routine: Routine): PartitionSegment[] {
  const span = routineSpan(routine);
  const pieces = dayPieces(routine);
  const lanes = pieceLanes(pieces);
  return pieces.map((piece) => {
    const { lane, lanes: laneCount } = lanes.get(piece.key) ?? SINGLE_LANE;
    return {
      block: piece.block,
      key: piece.key,
      left: (piece.start / span) * 100,
      width: ((piece.end - piece.start) / span) * 100,
      top: (lane / laneCount) * 100,
      height: 100 / laneCount,
    };
  });
}

/**
 * Lanes the partition bar needs to stack every overlap, so it can grow to fit them.
 * @example partitionLaneCount(weekdaysWithPodcast) // 2
 */
export function partitionLaneCount(routine: Routine): number {
  return maxLanes(dayPieces(routine));
}
