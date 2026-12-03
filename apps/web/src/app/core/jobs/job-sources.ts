import { hasApplied, hasResponded } from './job-progress';
import { JobApplication, JobSource, SOURCES } from './jobs';

/** How one source performed. */
export interface SourceStats {
  readonly source: JobSource;
  readonly jobs: number;
  readonly applied: number;
  readonly responded: number;
  /** Responded over applied; 0 when nothing was applied to. */
  readonly responseRate: number;
}

/**
 * Stats per source that has at least one job, most jobs first, ties in source order.
 * @example sourceStats(jobs)[0] // { source: 'linkedIn', jobs: 4, applied: 3, responded: 1, responseRate: 0.33 }
 */
export function sourceStats(jobs: readonly JobApplication[]): readonly SourceStats[] {
  return SOURCES.map((source) => statsOf(source, jobs))
    .filter((stats) => stats.jobs > 0)
    .sort((a, b) => b.jobs - a.jobs || SOURCES.indexOf(a.source) - SOURCES.indexOf(b.source));
}

/**
 * The source with the highest response rate among those with an application; ties go to the
 * source with more applications, then to source order. Undefined when nothing was applied to.
 * @example bestRespondingSource(jobs)?.source // 'gupy'
 */
export function bestRespondingSource(jobs: readonly JobApplication[]): SourceStats | undefined {
  const candidates = sourceStats(jobs).filter((stats) => stats.applied > 0);
  return [...candidates].sort(
    (a, b) =>
      b.responseRate - a.responseRate ||
      b.applied - a.applied ||
      SOURCES.indexOf(a.source) - SOURCES.indexOf(b.source),
  )[0];
}

function statsOf(source: JobSource, jobs: readonly JobApplication[]): SourceStats {
  const fromSource = jobs.filter((job) => job.source === source);
  const applied = fromSource.filter(hasApplied).length;
  const responded = fromSource.filter(hasResponded).length;
  const responseRate = applied === 0 ? 0 : responded / applied;
  return { source, jobs: fromSource.length, applied, responded, responseRate };
}
