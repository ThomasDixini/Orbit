import { weekdayIndex } from '../calendar/time-of-day';
import { parseIsoDate } from '../calendar/date-label';
import { shortDate } from './goal';
import { WEEKDAY_LABELS, weekdaysLabel } from './routine';
import { DayBlocks, NO_DAY_BLOCKS, runsOnDayBlocks } from './task-blocks';

/** How often a task shows up on the Today list. */
export type TaskRepeat = 'once' | 'daily' | 'weekly' | 'monthly' | 'yearly';

/**
 * A to-do for the Today list: once on a date, every day, on some weekdays, or every month or year
 * from a date.
 */
export interface Task {
  readonly id: string;
  readonly title: string;
  readonly categoryId?: string;
  /**
   * The routine block the task belongs to: it then shows only on the days that block's routine runs.
   * Tasks with none show every day their repeat says.
   */
  readonly blockId?: string;
  readonly repeat: TaskRepeat;
  /** Weekday indexes (Monday = 0) of a weekly task; empty otherwise. */
  readonly days: readonly number[];
  /**
   * ISO date (`YYYY-MM-DD`) of a task that happens once, or the first day of a monthly or yearly
   * task, which then comes back on that day of the month, or that day of the year.
   */
  readonly date?: string;
}

export type TaskDraft = Omit<Task, 'id'>;

/** What the task form starts a new task with, e.g. the block it is added from and its category. */
export type TaskPreset = Partial<Pick<TaskDraft, 'blockId' | 'categoryId' | 'repeat' | 'days'>>;

/**
 * The tasks that belong to a routine block.
 * @example tasksOfBlock(tasks, 'breakfast').map((task) => task.title) // ['Drink water']
 */
export function tasksOfBlock(tasks: readonly Task[], blockId: string): Task[] {
  return tasks.filter((task) => task.blockId === blockId);
}

/** Choices of the "Repeat" control, in display order. */
export const TASK_REPEAT_OPTIONS: readonly {
  readonly value: TaskRepeat;
  readonly label: string;
}[] = [
  { value: 'once', label: 'One time' },
  { value: 'daily', label: 'Every day' },
  { value: 'weekly', label: 'Some days' },
  { value: 'monthly', label: 'Every month' },
  { value: 'yearly', label: 'Every year' },
];

/**
 * Whether a repeat is tied to a date: the day of a one-time task, or the first day of a monthly or
 * yearly one.
 * @example isDated('monthly') // true
 */
export function isDated(repeat: TaskRepeat): boolean {
  return repeat === 'once' || repeat === 'monthly' || repeat === 'yearly';
}

/**
 * Whether a task's repeat brings it on a day, given that day's ISO date. Its block is not looked
 * at here: see `isDueOn`.
 * @example occursOn(gymMonWedFri, new Date(2026, 9, 26), '2026-10-26') // true (a Monday)
 */
export function occursOn(task: Task, day: Date, isoDay: string): boolean {
  if (task.repeat === 'daily') return true;
  if (task.repeat === 'weekly') return task.days.includes(weekdayIndex(day));
  if (task.repeat === 'once') return task.date === isoDay;
  if (task.date === undefined || isoDay < task.date) return false;
  return isAnniversary(task.repeat, parseIsoDate(task.date), day);
}

/**
 * Whether a task shows up on a day: its repeat brings it, and its block, if it has one, runs that day.
 * @example isDueOn(breakfastWater, new Date(2026, 9, 31), '2026-10-31', weekdayBlocks) // false (Saturday)
 */
export function isDueOn(task: Task, day: Date, isoDay: string, blocks: DayBlocks): boolean {
  return occursOn(task, day, isoDay) && runsOnDayBlocks(task, blocks);
}

/**
 * Whether a day is the monthly (or yearly) return of a start day. A start late in the month comes
 * back on the last day of shorter months: the 31st falls on Apr 30, and Feb 29 on Feb 28.
 */
function isAnniversary(repeat: 'monthly' | 'yearly', start: Date, day: Date): boolean {
  if (repeat === 'yearly' && day.getMonth() !== start.getMonth()) return false;
  const lastDayOfMonth = new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate();
  return day.getDate() === Math.min(start.getDate(), lastDayOfMonth);
}

/**
 * Short description of how often a task repeats, or on which day a one-off task is.
 * @example repeatLabel({ repeat: 'weekly', days: [0, 2, 4] }) // 'Mon, Wed, Fri'
 * @example repeatLabel({ repeat: 'once', days: [], date: '2026-10-30' }, '2026-10-28') // 'Oct 30'
 * @example repeatLabel({ repeat: 'monthly', days: [], date: '2026-10-05' }) // 'Every month on day 5'
 */
export function repeatLabel(
  task: Pick<Task, 'repeat' | 'days' | 'date'>,
  todayIso?: string,
): string {
  if (task.repeat === 'daily') return 'Every day';
  if (task.repeat === 'once') return onceLabel(task.date, todayIso);
  if (task.repeat === 'monthly') return monthlyLabel(task.date);
  if (task.repeat === 'yearly') return yearlyLabel(task.date);
  return task.days.length === WEEKDAY_LABELS.length ? 'Every day' : weekdaysLabel(task.days);
}

function monthlyLabel(date: string | undefined): string {
  if (date === undefined) return 'Every month';
  return `Every month on day ${parseIsoDate(date).getDate()}`;
}

function yearlyLabel(date: string | undefined): string {
  if (date === undefined) return 'Every year';
  return `Every year on ${shortDate(parseIsoDate(date))}`;
}

function onceLabel(date: string | undefined, todayIso: string | undefined): string {
  if (date === undefined || date === todayIso) return 'Today';
  return shortDate(parseIsoDate(date));
}

/**
 * Where a task that is not due today sits in the "Not today" list; `otherRoutine` is a task whose
 * repeat brings it today but whose block belongs to a routine that does not run today.
 */
export type NotTodayGroup = 'scheduled' | 'repeating' | 'otherRoutine' | 'past';

export interface NotTodayTask {
  readonly task: Task;
  readonly group: NotTodayGroup;
}

const GROUP_ORDER: readonly NotTodayGroup[] = ['scheduled', 'repeating', 'otherRoutine', 'past'];

/**
 * The tasks that are not due on a day, so they can still be edited or deleted: one-off tasks
 * scheduled ahead (soonest first), then repeating tasks, then one-off tasks whose day has passed
 * (latest first). Whether a past task was ever done is not known here, so none is marked as missed.
 * @example tasksNotToday(tasks, new Date(2026, 9, 28), '2026-10-28').map((item) => item.group)
 */
export function tasksNotToday(
  tasks: readonly Task[],
  day: Date,
  isoDay: string,
  blocks: DayBlocks = NO_DAY_BLOCKS,
): NotTodayTask[] {
  return tasks
    .filter((task) => !isDueOn(task, day, isoDay, blocks))
    .map((task): NotTodayTask => ({ task, group: groupOf(task, day, isoDay) }))
    .sort((first, second) => compareNotToday(first, second));
}

function groupOf(task: Task, day: Date, isoDay: string): NotTodayGroup {
  if (occursOn(task, day, isoDay)) return 'otherRoutine';
  if (task.repeat !== 'once') return 'repeating';
  return (task.date ?? isoDay) < isoDay ? 'past' : 'scheduled';
}

function compareNotToday(first: NotTodayTask, second: NotTodayTask): number {
  const byGroup = GROUP_ORDER.indexOf(first.group) - GROUP_ORDER.indexOf(second.group);
  if (byGroup !== 0) return byGroup;
  const firstDate = first.task.date ?? '';
  const secondDate = second.task.date ?? '';
  if (first.group === 'past') return secondDate.localeCompare(firstDate);
  if (first.group === 'scheduled') return firstDate.localeCompare(secondDate);
  return first.task.title.localeCompare(second.task.title);
}
