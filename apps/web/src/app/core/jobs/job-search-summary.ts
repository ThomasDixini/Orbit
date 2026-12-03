import { hasApplied, hasResponded, reachedStage } from './job-progress';
import { JobApplication } from './jobs';

/** A step of the funnel with how many jobs reached it and their share of the applied jobs. */
export interface FunnelStep {
  readonly step: 'applied' | 'responded' | 'interview' | 'offer';
  readonly count: number;
  readonly share: number;
}

/** The numbers of the Dashboard summary of the job search. */
export interface JobSearchSummary {
  readonly mapped: number;
  readonly applied: number;
  readonly savedToApply: number;
  readonly inProgress: number;
  readonly responded: number;
  readonly responseRate: number;
  readonly interviews: number;
  readonly interviewRate: number;
  /** Earliest status-change day of any job; undefined when there are no jobs. */
  readonly since: string | undefined;
  readonly funnel: readonly FunnelStep[];
}

/**
 * Summarises the whole job search; every rate is 0 while nothing was applied to.
 * @example summarizeJobSearch(jobs).responseRate // 0.25
 */
export function summarizeJobSearch(jobs: readonly JobApplication[]): JobSearchSummary {
  const applied = jobs.filter(hasApplied).length;
  const responded = jobs.filter(hasResponded).length;
  const interviews = jobs.filter((job) => reachedStage(job, 'interview')).length;
  return {
    mapped: jobs.length,
    applied,
    savedToApply: jobs.filter((job) => job.status === 'saved').length,
    inProgress: jobs.filter((job) => ['inReview', 'interview'].includes(job.status)).length,
    responded,
    responseRate: ratio(responded, applied),
    interviews,
    interviewRate: ratio(interviews, applied),
    since: earliestDay(jobs),
    funnel: buildFunnel(jobs, applied, responded),
  };
}

/**
 * The jobs currently at the offer status.
 * @example offers(jobs).length // 1
 */
export function offers(jobs: readonly JobApplication[]): readonly JobApplication[] {
  return jobs.filter((job) => job.status === 'offer');
}

function buildFunnel(
  jobs: readonly JobApplication[],
  applied: number,
  responded: number,
): readonly FunnelStep[] {
  const counts: readonly [FunnelStep['step'], number][] = [
    ['applied', applied],
    ['responded', responded],
    ['interview', jobs.filter((job) => reachedStage(job, 'interview')).length],
    ['offer', jobs.filter((job) => reachedStage(job, 'offer')).length],
  ];
  return counts.map(([step, count]) => ({ step, count, share: ratio(count, applied) }));
}

function earliestDay(jobs: readonly JobApplication[]): string | undefined {
  const days = jobs
    .flatMap((job) => job.statusChanges.map((change) => change.on))
    .sort((a, b) => a.localeCompare(b));
  return days[0];
}

function ratio(part: number, whole: number): number {
  return whole === 0 ? 0 : part / whole;
}
