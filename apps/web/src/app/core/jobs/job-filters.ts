import { latestChangeDay, reachedStage } from './job-progress';
import { JobApplication, JobSource, JobStatus, SOURCES, STATUSES } from './jobs';

/** Which jobs a list shows. */
export interface JobFilter {
  readonly search: string;
  readonly source?: JobSource;
  /** Keep only jobs that reached review or went further. */
  readonly onlyAdvanced: boolean;
}

/** One board column: a status and its jobs, newest status day first. */
export interface JobColumn {
  readonly status: JobStatus;
  readonly jobs: readonly JobApplication[];
}

/**
 * Keeps the jobs that match every part of the filter, in their input order.
 * @example filterJobs(jobs, { search: 'acme', source: 'gupy', onlyAdvanced: false })
 */
export function filterJobs(
  jobs: readonly JobApplication[],
  filter: JobFilter,
): readonly JobApplication[] {
  return jobs.filter((job) => passesFilter(job, filter));
}

/**
 * How many jobs each source has, zero included.
 * @example countBySource(jobs).gupy // 2
 */
export function countBySource(jobs: readonly JobApplication[]): Record<JobSource, number> {
  const counts = Object.fromEntries(SOURCES.map((source) => [source, 0])) as Record<
    JobSource,
    number
  >;
  for (const job of jobs) counts[job.source] += 1;
  return counts;
}

/**
 * One column per status in board order, empty ones included; cards are newest status day first.
 * @example groupByStatus(jobs)[0] // { status: 'saved', jobs: [...] }
 */
export function groupByStatus(jobs: readonly JobApplication[]): readonly JobColumn[] {
  return STATUSES.map((status) => ({
    status,
    jobs: jobs.filter((job) => job.status === status).sort(newestStatusDayFirst),
  }));
}

function passesFilter(job: JobApplication, filter: JobFilter): boolean {
  if (filter.source !== undefined && job.source !== filter.source) return false;
  if (filter.onlyAdvanced && !reachedStage(job, 'inReview')) return false;
  return matchesSearch(job, filter.search);
}

function matchesSearch(job: JobApplication, search: string): boolean {
  const needle = fold(search.trim());
  if (needle === '') return true;
  return fold(job.title).includes(needle) || fold(job.company).includes(needle);
}

function newestStatusDayFirst(a: JobApplication, b: JobApplication): number {
  return (
    latestChangeDay(b).localeCompare(latestChangeDay(a)) ||
    b.updatedAt.localeCompare(a.updatedAt) ||
    a.id.localeCompare(b.id)
  );
}

/** Lower-cases and strips accents so "Ação" and "acao" compare equal. */
function fold(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
}
