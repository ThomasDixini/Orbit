import { JobApplication, JobSource, JobStatus } from './jobs';

/** One status change of one job, ready to list in an activity feed. */
export interface RecentMove {
  readonly jobId: string;
  readonly title: string;
  readonly company: string;
  readonly source: JobSource;
  readonly status: JobStatus;
  readonly on: string;
}

interface PositionedMove extends RecentMove {
  readonly position: number;
}

/**
 * The latest status changes across all jobs, newest day first. On the same day the later change
 * in a job's history comes first, then the lower job id.
 * @example recentMoves(jobs, 5)[0] // { jobId: 'j1', title: 'Dev', company: 'Acme', source: 'gupy', status: 'offer', on: '2026-11-04' }
 */
export function recentMoves(jobs: readonly JobApplication[], limit: number): readonly RecentMove[] {
  return jobs
    .flatMap(positionedMoves)
    .sort(newestFirst)
    .slice(0, Math.max(0, limit))
    .map(withoutPosition);
}

function withoutPosition(move: PositionedMove): RecentMove {
  const { jobId, title, company, source, status, on } = move;
  return { jobId, title, company, source, status, on };
}

function positionedMoves(job: JobApplication): readonly PositionedMove[] {
  return job.statusChanges.map((change, position) => ({
    jobId: job.id,
    title: job.title,
    company: job.company,
    source: job.source,
    status: change.status,
    on: change.on,
    position,
  }));
}

function newestFirst(a: PositionedMove, b: PositionedMove): number {
  return b.on.localeCompare(a.on) || b.position - a.position || a.jobId.localeCompare(b.jobId);
}
