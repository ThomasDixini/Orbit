import { DayPiece } from './day-clock';

type Span = Pick<DayPiece, 'start' | 'end'>;

/** An ended block as stacked: `start` may be earlier than `from`, when it really started. */
export interface StackedPiece extends DayPiece {
  readonly from: number;
}

/**
 * How moments of the routine day map to drawn positions (both in minutes from the day's start)
 * once the timeline makes room for the blocks ended today that stack up above the "now" line.
 */
export interface TimelineStretch {
  /** Drawn position of a moment of the routine day, for pending blocks, hour lines and "now". */
  readonly at: (offset: number) => number;
  /**
   * Drawn span of an ended block: one stacked against the "now" line moves into the room made for
   * the stack; one ended in its own slot (a past block completed later) stays where it was planned.
   */
  readonly placeEnded: (piece: Span) => Span;
}

export const NO_STRETCH: TimelineStretch = {
  at: (offset) => offset,
  placeEnded: (piece) => ({ start: piece.start, end: piece.end }),
};

/**
 * Room for the stack of ended blocks. When the blocks stacked against "now" would climb over a
 * block still pending (or past the top of the day), the stretch between that block's end and "now"
 * grows to fit them, and everything after "now" moves down by the same amount, so no block is drawn
 * over another. Ended blocks drawn in their own slot are not part of the stack and need no room.
 * @example stretchForStack([gym18to19], [stack1842to1942], 1182).at(1182) // 1200: "now" moved down 18 minutes
 */
export function stretchForStack(
  pending: readonly DayPiece[],
  stack: readonly StackedPiece[],
  now: number,
): TimelineStretch {
  const against = stackedAgainst(now, stack);
  const past = pending.filter((piece) => piece.end <= now);
  const floor = Math.max(
    0,
    ...past.map((piece) => piece.end).filter((end) => against.some((item) => climbs(item, end))),
  );
  const stackTop = Math.min(
    now,
    ...against.filter((piece) => piece.from >= floor).map((piece) => piece.start),
  );
  if (stackTop >= floor) return NO_STRETCH;
  const needed = now - stackTop;
  const at = (offset: number): number => stretchedOffset(offset, floor, now, needed);
  const shift = floor - stackTop;
  return {
    at,
    placeEnded: (piece) =>
      piece.start >= stackTop
        ? { start: piece.start + shift, end: piece.end + shift }
        : { start: at(piece.start), end: at(piece.end) },
  };
}

/**
 * Whether a stacked block that started after `end` was pushed up past it. One that was already
 * running then (work, with a snack during it) shares that time and is drawn beside it instead.
 */
function climbs(piece: StackedPiece, end: number): boolean {
  return piece.from >= end && piece.start < end;
}

/**
 * The ended blocks piled up against "now": from the line upward, each one reaching the one below
 * it. A block ended earlier, with a gap below it, sits in its own slot and is left out.
 */
function stackedAgainst(now: number, stack: readonly StackedPiece[]): StackedPiece[] {
  let top = now;
  const against: StackedPiece[] = [];
  for (const piece of [...stack].sort((first, second) => second.end - first.end)) {
    if (piece.end < top) break;
    top = Math.min(top, piece.start);
    against.push(piece);
  }
  return against;
}

/** Before `floor` nothing moves; up to `now` the time spreads over `needed`; after it, all shifts. */
function stretchedOffset(offset: number, floor: number, now: number, needed: number): number {
  if (offset <= floor) return offset;
  if (offset > now) return offset + needed - (now - floor);
  return floor + ((offset - floor) / (now - floor)) * needed;
}
