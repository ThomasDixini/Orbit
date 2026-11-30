import { formatClock, toMinutes } from '../calendar/time-of-day';
import { MINUTES_PER_DAY, blockLength, offsetInDay, routineSpan } from './day-clock';
import { Routine, RoutineBlock } from './routine';

export type BlockOutcomeKind = 'done' | 'skipped';

/** A routine block completed or skipped today, and the `HH:MM` time it ended. */
export interface BlockOutcome {
  readonly routineId: string;
  readonly blockId: string;
  readonly outcome: BlockOutcomeKind;
  readonly at: string;
  /**
   * The block's name when the API recorded it, so the history still names a block whose routine was
   * deleted since. Absent on outcomes built here and on old ones whose block was already gone.
   */
  readonly blockName?: string;
  /** The routine's name when the API recorded it; absent like `blockName`. */
  readonly routineName?: string;
  /** The block's category when the API recorded it, if it had one. */
  readonly categoryId?: string;
}

/** How much one click of "extend" adds to a block, and the most the API accepts for a day. */
export const EXTENSION_STEP_MINUTES = 15;
export const MAX_EXTENSION_MINUTES = 240;

/** Extra time a block got today only; the routine keeps its planned hours. */
export interface BlockExtension {
  readonly routineId: string;
  readonly blockId: string;
  readonly minutes: number;
}

/** Today's version of a routine, after completing or skipping blocks, with how each block ended. */
export interface DayPlan {
  readonly routine: Routine;
  readonly outcomes: ReadonlyMap<string, BlockOutcomeKind>;
  /** Planned length in minutes of each block that ended today, before it was cut short. */
  readonly plannedLengths: ReadonlyMap<string, number>;
  /** Extra minutes each extended block got; for an ended block, only what it used. */
  readonly extensions: ReadonlyMap<string, number>;
}

/** A block placed in minutes from the start of the routine day. */
interface Span {
  readonly block: RoutineBlock;
  readonly start: number;
  readonly end: number;
}

/**
 * Applies today's extensions and outcomes to a routine. An extended block ends later and pushes
 * later blocks only as far as it reaches into them. A block completed or skipped early ends when it
 * was, and every block that was still ahead moves earlier by the time saved. Only today's view
 * changes; the stored routine stays as it is.
 * @example planDay(weekdays, [], [{ routineId: 'weekdays', blockId: 'csharp', minutes: 30 }])
 */
export function planDay(
  routine: Routine,
  outcomes: readonly BlockOutcome[],
  extensions: readonly BlockExtension[] = [],
): DayPlan {
  const own = outcomes
    .filter((outcome) => outcome.routineId === routine.id)
    .sort((first, second) => offsetOf(first.at, routine) - offsetOf(second.at, routine));
  const initial = routine.blocks.map((block): Span => {
    const start = offsetOf(block.start, routine);
    return { block, start, end: start + blockLength(block) };
  });
  const used = usedExtensions(routine, initial, own, extensions);
  const extended = [...initial]
    .sort((first, second) => first.start - second.start)
    .reduce((spans, span) => extend(spans, span.block.id, used.get(span.block.id)), initial);
  const spans = own.reduce(
    (current, outcome) => endEarly(current, outcome.blockId, offsetOf(outcome.at, routine)),
    extended,
  );
  return {
    routine: {
      ...routine,
      end: stretchedEnd(routine, initial, spans),
      blocks: spans.map((span) => toBlock(span, routine)),
    },
    outcomes: new Map(own.map((outcome) => [outcome.blockId, outcome.outcome])),
    plannedLengths: new Map(
      extended
        .filter((span) => own.some((outcome) => outcome.blockId === span.block.id))
        .map((span) => [span.block.id, span.end - span.start]),
    ),
    extensions: used,
  };
}

/** Minutes each block is extended by; one ended before the extra time ran out used only part. */
function usedExtensions(
  routine: Routine,
  spans: readonly Span[],
  outcomes: readonly BlockOutcome[],
  extensions: readonly BlockExtension[],
): Map<string, number> {
  const used = new Map<string, number>();
  for (const { routineId, blockId, minutes } of extensions) {
    const span = spans.find((candidate) => candidate.block.id === blockId);
    if (routineId !== routine.id || span === undefined) continue;
    const ended = outcomes.find((outcome) => outcome.blockId === blockId);
    const overtime = ended && Math.max(0, offsetOf(ended.at, routine) - span.end);
    const kept = Math.min(minutes, overtime ?? minutes);
    if (kept > 0) used.set(blockId, kept);
  }
  return used;
}

/**
 * Makes a block end later. A later block moves only when the block, or one it already pushed, now
 * reaches into it, so free time between blocks absorbs the extra minutes.
 */
function extend(spans: readonly Span[], blockId: string, minutes: number | undefined): Span[] {
  const target = spans.find((span) => span.block.id === blockId);
  if (target === undefined || minutes === undefined) return [...spans];
  const moved = [{ oldEnd: target.end, newEnd: target.end + minutes }];
  const result = new Map(spans.map((span) => [span.block.id, span]));
  result.set(blockId, { ...target, end: target.end + minutes });
  const later = spans
    .filter((span) => span !== target && span.start >= target.end)
    .sort((first, second) => first.start - second.start);
  for (const span of later) {
    const reaching = moved.filter((move) => span.start >= move.oldEnd).map((move) => move.newEnd);
    const delay = Math.max(span.start, ...reaching) - span.start;
    if (delay === 0) continue;
    moved.push({ oldEnd: span.end, newEnd: span.end + delay });
    result.set(span.block.id, { ...span, start: span.start + delay, end: span.end + delay });
  }
  return spans.map((span) => result.get(span.block.id) ?? span);
}

/** The day's end, later when extending carried a block past it (at most a full 24 hours). */
function stretchedEnd(routine: Routine, planned: readonly Span[], spans: readonly Span[]): string {
  const length = routineSpan(routine);
  const reached = spans
    .filter((_, index) => planned[index].end <= length)
    .reduce((latest, span) => Math.max(latest, span.end), length);
  if (reached === length) return routine.end;
  return formatClock((toMinutes(routine.start) + reached) % MINUTES_PER_DAY);
}

/** Ends a block at `at` and pulls every block that started after its old end earlier. */
function endEarly(spans: readonly Span[], blockId: string, at: number): Span[] {
  const target = spans.find((span) => span.block.id === blockId);
  if (target === undefined) return [...spans];
  const end = Math.min(target.end, Math.max(target.start, at));
  const saved = target.end - end;
  return spans.map((span) => {
    if (span === target) return { ...span, end };
    if (span.start < target.end) return span;
    return { ...span, start: span.start - saved, end: span.end - saved };
  });
}

function toBlock(span: Span, routine: Routine): RoutineBlock {
  const dayStart = toMinutes(routine.start);
  return {
    ...span.block,
    start: formatClock((dayStart + span.start) % MINUTES_PER_DAY),
    end: formatClock((dayStart + span.end) % MINUTES_PER_DAY),
  };
}

function offsetOf(clock: string, routine: Routine): number {
  return offsetInDay(toMinutes(clock), routine);
}
