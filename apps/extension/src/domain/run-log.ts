import { JobCard, Outcome } from './outcome';

const MAX_ENTRIES = 500;
const WENT_OUT: ReadonlySet<Outcome['kind']> = new Set(['sent', 'unconfirmed'] as const);

/** What happened to one job, kept so the user can look back and the day's limit can be counted. */
export interface LogEntry {
  readonly job: JobCard;
  readonly outcome: Outcome;
  /** The local day, as yyyy-MM-dd. */
  readonly on: string;
}

/**
 * The user's day, not the UTC one: an application at 22h in Brazil belongs to that day.
 * @example localDay(new Date(2026, 11, 28, 23)) // '2026-12-28'
 */
export function localDay(moment: Date): string {
  const parts = [moment.getFullYear(), moment.getMonth() + 1, moment.getDate()];
  return parts.map((part) => String(part).padStart(2, '0')).join('-');
}

/**
 * How many applications went out on a day. One the site did not confirm counts, since it may have gone out.
 * @example sentOn(log, '2026-12-28') // 12
 */
export function sentOn(log: readonly LogEntry[], day: string): number {
  return log.filter((entry) => entry.on === day && WENT_OUT.has(entry.outcome.kind)).length;
}

/**
 * Adds an entry, in place of one of the same job on the same day, and lets the oldest ones go. An application on a
 * company's site is told by both that site's page and the list it came from, and counts once.
 * @example withEntry([], entry).length // 1
 */
export function withEntry(log: readonly LogEntry[], entry: LogEntry): readonly LogEntry[] {
  const others = log.filter((kept) => kept.job.id !== entry.job.id || kept.on !== entry.on);
  return [...others, entry].slice(-MAX_ENTRIES);
}
