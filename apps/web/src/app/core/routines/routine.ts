import { toMinutes } from '../calendar/time-of-day';
import {
  MINUTES_PER_DAY,
  blockLength,
  blockMinutesWithin,
  dayPieces,
  hourMarks,
  offsetInDay,
  routineSpan,
} from './day-clock';

export { blockMinutesWithin, routineSpan } from './day-clock';

/** A slice of the day, optionally tied to a category so it counts toward its goals. */
export interface RoutineBlock {
  readonly id: string;
  readonly name: string;
  readonly start: string;
  /** At or before `start` when the block runs past midnight. */
  readonly end: string;
  readonly categoryId?: string;
  /**
   * Weekday indexes (Monday = 0) the block runs on. Missing or empty means every day of its routine, so a
   * routine saved before blocks had days of their own keeps working unchanged.
   */
  readonly days?: readonly number[];
}

/** A day template (e.g. weekdays) with its hours and blocks. */
export interface Routine {
  readonly id: string;
  readonly name: string;
  /** Weekday indexes, Monday = 0. */
  readonly days: readonly number[];
  readonly start: string;
  /** Equal to `start` for a full 24-hour day; before it when the day runs past midnight. */
  readonly end: string;
  readonly blocks: readonly RoutineBlock[];
}

/** The longest routine name the API accepts. */
export const MAX_ROUTINE_NAME_LENGTH = 40;

export const WEEKDAY_LABELS: readonly string[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * Weekdays a block runs on inside its routine: its own when it has some, else every day of the routine.
 * @example blockWeekdays({ ...drawing, days: [0, 2, 4] }, weekdays) // [0, 2, 4]
 */
export function blockWeekdays(
  block: RoutineBlock,
  routine: Pick<Routine, 'days'>,
): readonly number[] {
  const own = block.days ?? [];
  return own.length === 0 ? routine.days : routine.days.filter((day) => own.includes(day));
}

/**
 * The routine as it runs on one weekday: only the blocks that run that day. The same routine when every
 * block runs every day, so a routine without block days costs nothing.
 * @example routineOnWeekday(normal, 1).blocks.some((block) => block.id === 'drawing') // false (drawing is Mon/Wed/Fri)
 */
export function routineOnWeekday(routine: Routine, weekday: number): Routine {
  if (routine.blocks.every((block) => (block.days ?? []).length === 0)) return routine;
  const blocks = routine.blocks.filter((block) => blockWeekdays(block, routine).includes(weekday));
  return { ...routine, blocks };
}

/**
 * Blocks ordered by start time.
 * @example sortBlocks(routine.blocks)[0].name // 'Work'
 */
export function sortBlocks(blocks: readonly RoutineBlock[]): RoutineBlock[] {
  return [...blocks].sort((first, second) => toMinutes(first.start) - toMinutes(second.start));
}

/**
 * Blocks in the order the routine day lives them, so one past midnight comes last on a day that
 * runs late. The hours off the day are split in two: a block starting shortly before the day
 * comes first, one starting after its end comes last.
 * @example blocksInDayOrder({ ...weekdays, start: '18:00', end: '02:00' })[0].start // '18:00'
 */
export function blocksInDayOrder(routine: Routine): RoutineBlock[] {
  const offBefore = (MINUTES_PER_DAY - routineSpan(routine)) / 2;
  const position = ({ start }: RoutineBlock): number =>
    (offsetInDay(toMinutes(start), routine) + offBefore) % MINUTES_PER_DAY;
  return [...routine.blocks].sort((first, second) => position(first) - position(second));
}

/**
 * Human messages for blocks that take no time. An end before the start is not an issue (the
 * block runs past midnight), and neither is an overlap (a podcast can run during work).
 * @example scheduleIssues([{ ...lunch, end: lunch.start }]) // ['"Lunch" starts and ends at the same time']
 */
export function scheduleIssues(blocks: readonly RoutineBlock[]): string[] {
  return sortBlocks(blocks)
    .filter((block) => blockLength(block) === 0)
    .map((block) => `"${block.name}" starts and ends at the same time`);
}

/**
 * Minutes per day covered by at least one block; overlapping time counts once.
 * @example plannedMinutes(routine) // 540
 */
export function plannedMinutes(routine: Routine): number {
  let covered = 0;
  let coveredUntil = 0;
  for (const piece of dayPieces(routine)) {
    const start = Math.max(piece.start, coveredUntil);
    if (piece.end <= start) continue;
    covered += piece.end - start;
    coveredUntil = piece.end;
  }
  return covered;
}

/**
 * Minutes per week each category gets in this routine; blocks without a category are skipped.
 * @example weeklyMinutesByCategory(weekdays).get('study') // 450
 */
export function weeklyMinutesByCategory(routine: Routine): Map<string, number> {
  const totals = new Map<string, number>();
  for (const block of routine.blocks) {
    if (block.categoryId === undefined) continue;
    const weekly = blockMinutesWithin(block, routine) * blockWeekdays(block, routine).length;
    totals.set(block.categoryId, (totals.get(block.categoryId) ?? 0) + weekly);
  }
  return totals;
}

/**
 * Minutes of one routine day each category gets, largest first; blocks without a category are
 * skipped and overlapping blocks each count their own time.
 * @example dailyMinutesByCategory(weekdays) // [['networking', 120], ['study', 90]]
 */
export function dailyMinutesByCategory(routine: Routine): [string, number][] {
  const totals = new Map<string, number>();
  for (const block of routine.blocks) {
    if (block.categoryId === undefined) continue;
    const minutes = blockMinutesWithin(block, routine);
    totals.set(block.categoryId, (totals.get(block.categoryId) ?? 0) + minutes);
  }
  return [...totals].sort((first, second) => second[1] - first[1]);
}

/** Hour labels the horizontal bar fits without overlapping; longer days label every few hours. */
const MAX_HOUR_TICKS = 10;

/**
 * Tick labels with their position along the day, in percent: hourly for a working day,
 * every few hours for a long one (every 3h across 24 hours).
 * @example hourTicks({ start: '08:00', end: '10:00' })[1] // { label: '09:00', offset: 50 }
 */
export function hourTicks(
  routine: Pick<Routine, 'start' | 'end'>,
): { readonly label: string; readonly offset: number }[] {
  const span = routineSpan(routine);
  const stepHours = Math.max(1, Math.ceil(span / 60 / (MAX_HOUR_TICKS - 1)));
  return hourMarks(routine, stepHours).map(({ label, offset }) => ({
    label,
    offset: (offset / span) * 100,
  }));
}

/**
 * Compact label for a set of weekdays: a range when contiguous, a list otherwise.
 * @example weekdaysLabel([0, 1, 2, 3, 4]) // 'Mon–Fri'
 */
export function weekdaysLabel(days: readonly number[]): string {
  const sorted = [...days].sort((first, second) => first - second);
  if (sorted.length === 0) return 'No days';
  const isContiguous = sorted.every((day, index) => index === 0 || day === sorted[index - 1] + 1);
  if (isContiguous && sorted.length > 1) {
    return `${WEEKDAY_LABELS[sorted[0]]}–${WEEKDAY_LABELS[sorted[sorted.length - 1]]}`;
  }
  return sorted.map((day) => WEEKDAY_LABELS[day]).join(', ');
}
