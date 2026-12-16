import { parseIsoDate } from '../calendar/date-label';
import { toMinutes } from '../calendar/time-of-day';
import { Category, findCategory } from './category';
import { MINUTES_PER_DAY } from './day-clock';
import { BlockOutcome, BlockOutcomeKind } from './day-plan';
import { Goal, GoalPeriod, isGoalMet, isGoalOff, shortDate } from './goal';
import { Routine } from './routine';
import { activeLocale } from '../i18n/active-locale';

/** A routine block as it ended on a past day. */
export interface HistoryBlock {
  readonly key: string;
  readonly name: string;
  readonly routineName: string;
  readonly outcome: BlockOutcomeKind;
  /** `HH:MM` it was completed or skipped at. */
  readonly at: string;
  readonly category?: Category;
}

/**
 * The blocks completed or skipped on a day, in the order they ended; a night shift's 00:30 comes after
 * its 23:50. Blocks are named as they were when recorded, so one whose block or routine was deleted
 * since is still listed by its name; an outcome recorded before names were kept falls back to the
 * current names.
 * @example historyBlocks(outcomes, routines, categories)[0].name // 'C# study'
 */
export function historyBlocks(
  outcomes: readonly BlockOutcome[],
  routines: readonly Routine[],
  categories: readonly Category[],
): HistoryBlock[] {
  const endedAt = (outcome: BlockOutcome): number => endedOffset(outcome, routines);
  return [...outcomes]
    .sort((first, second) => endedAt(first) - endedAt(second))
    .map((outcome) => toHistoryBlock(outcome, routines, categories));
}

function toHistoryBlock(
  outcome: BlockOutcome,
  routines: readonly Routine[],
  categories: readonly Category[],
): HistoryBlock {
  const routine = routines.find((candidate) => candidate.id === outcome.routineId);
  const block = routine?.blocks.find((candidate) => candidate.id === outcome.blockId);
  const isRecordedByName = outcome.blockName !== undefined;
  return {
    key: `${outcome.routineId}/${outcome.blockId}`,
    name: outcome.blockName ?? block?.name ?? 'Removed block',
    routineName: outcome.routineName ?? routine?.name ?? 'Removed routine',
    outcome: outcome.outcome,
    at: outcome.at,
    category: findCategory(categories, isRecordedByName ? outcome.categoryId : block?.categoryId),
  };
}

/**
 * Minutes from the midnight that opens the day, past 24:00 for what a routine running past midnight
 * ended after it (its routine's start is the only hint, so a deleted routine's outcomes read as is).
 */
function endedOffset(outcome: BlockOutcome, routines: readonly Routine[]): number {
  const at = toMinutes(outcome.at);
  const routine = routines.find((candidate) => candidate.id === outcome.routineId);
  if (routine === undefined) return at;
  const start = toMinutes(routine.start);
  const runsPastMidnight = toMinutes(routine.end) <= start;
  return runsPastMidnight && at < start ? at + MINUTES_PER_DAY : at;
}

/**
 * Goals met as of a day: frequency goals that reached their target in the period around it, and
 * objectives marked achieved on that very day.
 * @example goalsMetOn(goals, '2026-10-28').map((goal) => goal.id) // ['g1', 'g3']
 */
export function goalsMetOn(goals: readonly Goal[], isoDay: string): Goal[] {
  return goals.filter((goal) =>
    goal.type === 'objective' ? goal.achievedOn === isoDay : isGoalMet(goal),
  );
}

/**
 * Frequency goals that had not reached their target in the period around the day; one with no target
 * that week was not short of anything.
 * @example goalsShortOn(goals).map((goal) => goal.id) // ['g4']
 */
export function goalsShortOn(goals: readonly Goal[]): Goal[] {
  return goals.filter((goal) => goal.type === 'frequency' && !isGoalOff(goal) && !isGoalMet(goal));
}

/**
 * The period of a goal around a day, named for the history.
 * @example historyPeriodLabel('weekly', '2026-10-28') // 'Week of Oct 26'
 */
export function historyPeriodLabel(period: GoalPeriod, isoDay: string, deadline?: string): string {
  const day = parseIsoDate(isoDay);
  switch (period) {
    case 'daily':
      return shortDate(day);
    case 'weekly':
      return `Week of ${shortDate(mondayOf(day))}`;
    case 'monthly':
      return new Intl.DateTimeFormat(activeLocale(), { month: 'long', year: 'numeric' }).format(
        day,
      );
    case 'yearly':
      return new Intl.DateTimeFormat(activeLocale(), { year: 'numeric' }).format(day);
    case 'custom':
      return deadline === undefined
        ? 'Custom period'
        : `Until ${shortDate(parseIsoDate(deadline))}`;
  }
}

function mondayOf(day: Date): Date {
  const daysSinceMonday = (day.getDay() + 6) % 7;
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() - daysSinceMonday);
}
