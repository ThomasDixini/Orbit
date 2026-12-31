import { JobCard } from './outcome';
import { LogEntry } from './run-log';
import { jobKey } from './sites';

const MAX_SETTLED = 5000;
const MAX_BY_HAND = 200;

/** What names a job in the list of the settled ones. An e-mail address names a person, who may have other jobs. */
function keysOf({ id, address = 'mailto:' }: JobCard): string[] {
  return address.startsWith('mailto:') ? [id] : [id, jobKey(address)];
}

/**
 * Whether nothing is left to do for this job, seen here or in another announcement of it.
 * @example isSettled(['7'], { id: '7', title: 'Dev', company: 'Acme', place: '' }) // true
 */
export function isSettled(settled: readonly string[], job: JobCard): boolean {
  return keysOf(job).some((key) => settled.includes(key));
}

/** Adds a job to the settled ones, and lets the oldest ones go. */
export function withSettled(settled: readonly string[], job: JobCard): readonly string[] {
  return [...new Set([...settled, ...keysOf(job)])].slice(-MAX_SETTLED);
}

/** Adds a job left for the user to apply to, in place of an earlier entry of the same job. */
export function withJobByHand(jobs: readonly LogEntry[], entry: LogEntry): readonly LogEntry[] {
  return [...withoutJob(jobs, entry.job.id), entry].slice(-MAX_BY_HAND);
}

/** @example withoutJob(jobs, '7') // the others */
export function withoutJob(jobs: readonly LogEntry[], jobId: string): readonly LogEntry[] {
  return jobs.filter((entry) => entry.job.id !== jobId);
}
