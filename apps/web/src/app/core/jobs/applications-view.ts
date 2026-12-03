import { isoDate } from '../calendar/date-label';
import { groupByStatus } from './job-filters';
import { RequirementMatch, latestChangeDay, requirementMatch } from './job-progress';
import { JobApplication, JobStatus, JobStatusChange, STATUSES } from './jobs';

/** How the Applications page lays the jobs out. */
export type ApplicationsView = 'board' | 'list';

/** The two numbers of the page subtitle. */
export interface SentAndSaved {
  readonly sent: number;
  readonly saved: number;
}

/** One line of the list view. */
export interface JobRow {
  readonly job: JobApplication;
  readonly match: RequirementMatch;
  /** ISO day of the latest status change. */
  readonly lastMove: string;
}

/** The days a status change may be dated: from the job's last change up to tomorrow. */
export interface MoveDayRange {
  readonly min: string;
  readonly max: string;
}

const MILLISECONDS_PER_DAY = 86_400_000;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Jobs that left `saved` (sent) and jobs still saved to apply.
 * @example countSentAndSaved(jobs) // { sent: 2, saved: 1 }
 */
export function countSentAndSaved(jobs: readonly JobApplication[]): SentAndSaved {
  const saved = jobs.filter((job) => job.status === 'saved').length;
  return { sent: jobs.length - saved, saved };
}

/**
 * List rows in the order of the board read column by column.
 * @example buildJobRows(jobs, new Set(['c#']))[0].match // { met: 1, total: 2 }
 */
export function buildJobRows(
  jobs: readonly JobApplication[],
  ownedKeys: ReadonlySet<string>,
): readonly JobRow[] {
  return groupByStatus(jobs)
    .flatMap((column) => column.jobs)
    .map((job) => ({
      job,
      match: requirementMatch(job, ownedKeys),
      lastMove: latestChangeDay(job),
    }));
}

/**
 * The statuses a job can move to: every one but its current status, in board order.
 * @example moveTargets('saved') // ['applied', 'inReview', 'interview', 'offer', 'rejected']
 */
export function moveTargets(current: JobStatus): readonly JobStatus[] {
  return STATUSES.filter((status) => status !== current);
}

/**
 * The status a move most likely goes to: the next one on the board, or the first other one.
 * @example suggestedTarget('saved') // 'applied'
 */
export function suggestedTarget(current: JobStatus): JobStatus {
  const next = STATUSES[STATUSES.indexOf(current) + 1];
  return next ?? moveTargets(current)[0];
}

/**
 * The earliest and latest day a move of the job can be dated; the API accepts up to tomorrow for
 * people behind UTC.
 * @example moveDayRange(job, new Date(2026, 10, 12)) // { min: '2026-11-05', max: '2026-11-13' }
 */
export function moveDayRange(job: JobApplication, today: Date): MoveDayRange {
  const tomorrow = new Date(today.getTime() + MILLISECONDS_PER_DAY);
  return { min: latestChangeDay(job), max: isoDate(tomorrow) };
}

/**
 * Today, or the job's last change day when that is still ahead of today.
 * @example defaultMoveDay(job, new Date(2026, 10, 12)) // '2026-11-12'
 */
export function defaultMoveDay(job: JobApplication, today: Date): string {
  const { min } = moveDayRange(job, today);
  const day = isoDate(today);
  return day < min ? min : day;
}

/**
 * True when the text is an ISO day inside the range.
 * @example isMoveDayAllowed('2026-11-12', { min: '2026-11-05', max: '2026-11-13' }) // true
 */
export function isMoveDayAllowed(day: string, range: MoveDayRange): boolean {
  return ISO_DAY.test(day) && day >= range.min && day <= range.max;
}

/**
 * The status changes of a job, latest day first; changes on one day keep the newest first.
 * @example historyNewestFirst(job)[0] // { status: 'applied', on: '2026-11-05' }
 */
export function historyNewestFirst(job: JobApplication): readonly JobStatusChange[] {
  return [...job.statusChanges].reverse().sort((a, b) => b.on.localeCompare(a.on));
}
