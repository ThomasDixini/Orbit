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

/** How much one click of "advance" moves a block, and the most the API accepts for a day. */
export const ADVANCE_STEP_MINUTES = 15;
export const MAX_ADVANCE_MINUTES = 240;

/** Minutes a block of a routine was adjusted by, today only. */
export interface BlockMinutes {
  readonly routineId: string;
  readonly blockId: string;
  readonly minutes: number;
}

/** Extra time a block got today only; the routine keeps its planned hours. */
export type BlockExtension = BlockMinutes;

/** How much earlier a block happens today only, keeping its length. */
export type BlockAdvance = BlockMinutes;

/** Today's version of a routine, after completing or skipping blocks, with how each block ended. */
export interface DayPlan {
  readonly routine: Routine;
  readonly outcomes: ReadonlyMap<string, BlockOutcomeKind>;
  /** Planned length in minutes of each block that ended today, before it was cut short. */
  readonly plannedLengths: ReadonlyMap<string, number>;
  /** Extra minutes each extended block got; for an ended block, only what it used. */
  readonly extensions: ReadonlyMap<string, number>;
  /** Minutes earlier each advanced block happens. */
  readonly advances: ReadonlyMap<string, number>;
}

/** A block placed in minutes from the start of the routine day. */
interface Span {
  readonly block: RoutineBlock;
  readonly start: number;
  readonly end: number;
  /**
   * Minutes it happens earlier. `start` and `end` leave them out until the very end, so extensions
   * and outcomes work on the planned order.
   */
  readonly advanced: number;
}

/**
 * Whether a block can still move another step earlier: not past the start of the routine day, not
 * leaving the block before it shorter than a step, nor past the most the API accepts.
 * @example canAdvance(work, weekdays, 0) // false: the day starts when work does
 */
export function canAdvance(
  block: Pick<RoutineBlock, 'id' | 'start'>,
  routine: Pick<Routine, 'start' | 'end' | 'blocks'>,
  advancedMinutes: number,
): boolean {
  if (advancedMinutes + ADVANCE_STEP_MINUTES > MAX_ADVANCE_MINUTES) return false;
  const start = offsetInDay(toMinutes(block.start), routine);
  const newStart = start - ADVANCE_STEP_MINUTES;
  if (newStart < 0) return false;
  return routine.blocks.every((other) => {
    const from = offsetInDay(toMinutes(other.start), routine);
    const to = from + blockLength(other);
    const isCut = other.id !== block.id && to > from && to <= start && to > newStart;
    return !isCut || newStart - from >= ADVANCE_STEP_MINUTES;
  });
}

/**
 * Applies today's advances, extensions and outcomes to a routine. An advanced block starts and ends earlier;
 * a pending block planned before it ends when it now starts, and no other moves. An extended block ends later and pushes
 * later blocks only as far as it reaches into them. A block completed or skipped early ends when it
 * was, and every block that was still ahead moves earlier by the time saved. Only today's view
 * changes; the stored routine stays as it is.
 * @example planDay(weekdays, [], [{ routineId: 'weekdays', blockId: 'csharp', minutes: 30 }])
 */
export function planDay(
  routine: Routine,
  outcomes: readonly BlockOutcome[],
  extensions: readonly BlockExtension[] = [],
  advances: readonly BlockAdvance[] = [],
): DayPlan {
  const own = outcomes
    .filter((outcome) => outcome.routineId === routine.id)
    .sort((first, second) => offsetOf(first.at, routine) - offsetOf(second.at, routine));
  const initial = routine.blocks.map((block): Span => {
    const start = offsetOf(block.start, routine);
    return { block, start, end: start + blockLength(block), advanced: 0 };
  });
  const marked = markAdvanced(routine, initial, advances);
  const used = usedExtensions(routine, marked, own, extensions);
  const extended = [...marked]
    .sort((first, second) => first.start - second.start)
    .reduce((spans, span) => extend(spans, span.block.id, used.get(span.block.id)), marked);
  const ended = own.reduce(
    (current, outcome) => endEarly(current, outcome.blockId, offsetOf(outcome.at, routine)),
    extended,
  );
  const spans = moveAdvanced(ended, new Set(own.map((outcome) => outcome.blockId)));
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
    advances: new Map(
      marked.filter((span) => span.advanced > 0).map((span) => [span.block.id, span.advanced]),
    ),
  };
}

/** Notes how much earlier each block happens, never before the routine day starts. */
function markAdvanced(
  routine: Routine,
  spans: readonly Span[],
  advances: readonly BlockAdvance[],
): Span[] {
  return spans.map((span) => {
    const found = advances.find(
      (item) => item.routineId === routine.id && item.blockId === span.block.id,
    );
    return { ...span, advanced: Math.min(found?.minutes ?? 0, span.start) };
  });
}

/**
 * Moves the advanced blocks earlier. A pending block that was over by the time one of them was to
 * start now ends when it does; blocks planned to overlap keep overlapping.
 */
function moveAdvanced(spans: readonly Span[], ended: ReadonlySet<string>): Span[] {
  const moved = spans.map((span) => {
    const by = Math.min(span.advanced, span.start);
    return { ...span, start: span.start - by, end: span.end - by };
  });
  return moved.map((span, index) => {
    if (ended.has(span.block.id)) return span;
    const starts = moved
      .filter((next, at) => next.advanced > 0 && spans[at].start >= spans[index].end)
      .map((next) => next.start);
    return { ...span, end: Math.max(span.start, Math.min(span.end, ...starts)) };
  });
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
    const overtime = ended && Math.max(0, offsetOf(ended.at, routine) + span.advanced - span.end);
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
  // An advanced block frees the time it left early, which absorbs part of the extension.
  const moved = [{ oldEnd: target.end, newEnd: target.end + minutes - target.advanced }];
  const result = new Map(spans.map((span) => [span.block.id, span]));
  result.set(blockId, { ...target, end: target.end + minutes });
  const later = spans
    .filter((span) => span !== target && span.start >= target.end)
    .sort((first, second) => first.start - second.start);
  for (const span of later) {
    const reaching = moved.filter((move) => span.start >= move.oldEnd).map((move) => move.newEnd);
    const delay = Math.max(span.start, ...reaching) - span.start;
    if (delay === 0) continue;
    moved.push({ oldEnd: span.end, newEnd: span.end + delay - span.advanced });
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

/**
 * Ends a block at the clock offset `at` and pulls every block planned after it earlier by the time
 * saved.
 */
function endEarly(spans: readonly Span[], blockId: string, at: number): Span[] {
  const target = spans.find((span) => span.block.id === blockId);
  if (target === undefined) return [...spans];
  const end = Math.min(target.end, Math.max(target.start, at + target.advanced));
  const saved = Math.max(0, freeFrom(spans, target) - end);
  return spans.map((span) => {
    if (span === target) return { ...span, end };
    if (span.start < target.end) return span;
    const shift = Math.min(saved, span.start);
    return { ...span, start: span.start - shift, end: span.end - shift };
  });
}

/** When a block was due to be over: its end, or sooner if a later one was advanced into it. */
function freeFrom(spans: readonly Span[], target: Span): number {
  const advancedStarts = spans
    .filter((span) => span !== target && span.advanced > 0 && span.start >= target.end)
    .map((span) => span.start - span.advanced + target.advanced);
  return Math.min(target.end, ...advancedStarts);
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
