import { toMinutes } from '../calendar/time-of-day';
import { DayPiece, blockLength, offsetInDay, routineSpan } from './day-clock';
import { Routine, RoutineBlock } from './routine';
import { StackedPiece } from './timeline-stretch';

/** Most room a block cut short is given, so one finished in a minute still shows. */
const MAX_ENDED_ROOM_MINUTES = 30;
/** Blocks cut short share a row side by side, so a run of quick completions stays compact. */
const BLOCKS_PER_ROW = 4;

/** An ended block placed in its row: side by side with others when several were cut short at once. */
export interface EndedPiece extends StackedPiece {
  /** Key of the first piece of the row; the pieces of a row are laid out together. */
  readonly row: string;
  readonly column: number;
  readonly columns: number;
}

interface EndedBlock {
  readonly block: RoutineBlock;
  readonly order: number;
  readonly start: number;
  readonly end: number;
  /** Least time it is drawn with: its planned length, up to half an hour. */
  readonly room: number;
}

interface EndedRow {
  readonly members: readonly EndedBlock[];
  /** When the first of its blocks really started. */
  readonly from: number;
  readonly top: number;
  readonly bottom: number;
}

/**
 * Ended blocks from the latest to the earliest. One that ran its whole time stays in its own slot;
 * one cut short is drawn upward from when it ended (never past `limit`, the "now" line), pushing up
 * the blocks that came before it.
 * @example stackUpFrom(850, ended, routine, new Map([['guitar', 60]]), pending)
 */
export function stackUpFrom(
  limit: number,
  blocks: readonly RoutineBlock[],
  routine: Routine,
  plannedLengths: ReadonlyMap<string, number>,
  pending: readonly DayPiece[],
): EndedPiece[] {
  const ended = latestFirst(blocks, routine, plannedLengths);
  const inOwnSlot = [...pending, ...ended.filter((entry) => !isCutShort(entry))];
  const rows: EndedRow[] = [];
  for (const members of groupInRows(ended, limit, inOwnSlot)) {
    rows.push(placeRow(members, limit, rows));
  }
  return rows.flatMap(toPieces);
}

/**
 * Ended blocks at their planned length, each starting no earlier than the ones that were over by
 * then are drawn to.
 * @example stackDown(ended, routine, new Map([['guitar', 60]]))
 */
export function stackDown(
  blocks: readonly RoutineBlock[],
  routine: Routine,
  plannedLengths: ReadonlyMap<string, number>,
): DayPiece[] {
  const span = routineSpan(routine);
  const placed: { readonly piece: DayPiece; readonly endedAt: number }[] = [];
  const earliestFirst = blocks
    .map((block) => ({ block, ...actualSpan(block, routine) }))
    .sort((first, second) => first.start - second.start);
  for (const { block, start, end } of earliestFirst) {
    const before = placed.filter(({ endedAt }) => endedAt <= start).map(({ piece }) => piece.end);
    const top = Math.min(span, Math.max(start, ...before));
    // Zero means "unknown", so fall back to how long the block actually ran.
    const length = plannedLengths.get(block.id) || end - start;
    const piece = { block, key: pieceKey(block), start: top, end: Math.min(span, top + length) };
    placed.push({ piece, endedAt: end });
  }
  return placed.map(({ piece }) => piece);
}

/** Latest end first; on a tie the one that started, or was ended, later comes first. */
function latestFirst(
  blocks: readonly RoutineBlock[],
  routine: Routine,
  plannedLengths: ReadonlyMap<string, number>,
): EndedBlock[] {
  return blocks
    .map((block, order) => {
      // Zero means "unknown", so it gets the whole room.
      const planned = plannedLengths.get(block.id) || MAX_ENDED_ROOM_MINUTES;
      const room = Math.min(planned, MAX_ENDED_ROOM_MINUTES);
      return { block, order, room, ...actualSpan(block, routine) };
    })
    .sort(
      (first, second) =>
        second.end - first.end || second.start - first.start || second.order - first.order,
    );
}

/** Blocks cut short that would be drawn over one another share a row; any other has its own. */
function groupInRows(
  entries: readonly EndedBlock[],
  limit: number,
  inOwnSlot: readonly Pick<DayPiece, 'start' | 'end'>[],
): EndedBlock[][] {
  const rows: EndedBlock[][] = [];
  for (const entry of entries) {
    const end = Math.min(entry.end, limit);
    // Beside a block running at that moment only part of the width is left: too little to share.
    const isAlongside = inOwnSlot.some((other) => other.start < end && other.end > end);
    const row = rows.at(-1);
    if (row !== undefined && !isAlongside && fitsInRow(entry, end, row, limit)) row.push(entry);
    else rows.push([entry]);
  }
  return rows;
}

function fitsInRow(
  entry: EndedBlock,
  end: number,
  row: readonly EndedBlock[],
  limit: number,
): boolean {
  const isRowOpen = row.length < BLOCKS_PER_ROW && row.every(isCutShort);
  return isRowOpen && isCutShort(entry) && end > placeRow(row, limit, []).top;
}

/**
 * A row ends when its blocks did, or right above the rows below it. A block that ran its whole time
 * only pushes up what was over before it started: a snack during work stays beside it.
 */
function placeRow(
  members: readonly EndedBlock[],
  limit: number,
  below: readonly EndedRow[],
): EndedRow {
  const from = Math.min(...members.map((entry) => entry.start));
  const end = Math.max(...members.map((entry) => entry.end));
  const ceilings = below
    .filter((row) => row.from >= end || row.members.every(isCutShort))
    .map((row) => row.top);
  const bottom = Math.min(end, limit, ...ceilings);
  // May go above the start of the day: the timeline then stretches to fit (`stretchForStack`).
  const top = Math.min(from, bottom - Math.max(...members.map((entry) => entry.room)));
  return { members, from, top, bottom };
}

function toPieces({ members, from, top, bottom }: EndedRow): EndedPiece[] {
  // Oldest on the left: the row was built latest first.
  const oldestFirst = [...members].reverse();
  return oldestFirst.map(({ block }, column) => ({
    block,
    key: pieceKey(block),
    start: top,
    end: bottom,
    from,
    row: pieceKey(oldestFirst[0].block),
    column,
    columns: members.length,
  }));
}

function isCutShort({ start, end, room }: EndedBlock): boolean {
  return end - start < room;
}

function actualSpan(block: RoutineBlock, routine: Routine): { start: number; end: number } {
  const start = offsetInDay(toMinutes(block.start), routine);
  return { start, end: start + blockLength(block) };
}

function pieceKey(block: RoutineBlock): string {
  return `${block.id}#0`;
}
