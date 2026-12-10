import { JobApplication, JobStatus, WithRequirements, skillKey } from './jobs';

/** The steps of a hiring process an application can reach, lowest first; rejection is not one. */
export type JobStage = 'applied' | 'inReview' | 'interview' | 'offer';

/** The stages in the order they are reached. */
export const STAGES: readonly JobStage[] = ['applied', 'inReview', 'interview', 'offer'];

const RESPONSE_STATUSES: ReadonlySet<JobStatus> = new Set([
  'inReview',
  'interview',
  'offer',
  'rejected',
]);

/** How many of the required skills of a job the user owns. */
export interface RequirementMatch {
  readonly met: number;
  readonly total: number;
}

/**
 * True when the job was ever moved past `saved`.
 * @example hasApplied(job) // true for a job that went saved -> applied
 */
export function hasApplied(job: JobApplication): boolean {
  return job.statusChanges.some((change) => change.status !== 'saved');
}

/**
 * True when an applied job got any answer: review, interview, offer or rejection.
 * @example hasResponded(job) // true for applied -> rejected
 */
export function hasResponded(job: JobApplication): boolean {
  if (!hasApplied(job)) return false;
  return job.statusChanges.some((change) => RESPONSE_STATUSES.has(change.status));
}

/**
 * Position of a stage in the process, or -1 for a status that is not a stage.
 * @example stageRank('interview') // 2
 */
export function stageRank(status: JobStatus): number {
  return STAGES.indexOf(status as JobStage);
}

/**
 * The furthest stage the job ever reached, or undefined when it was never applied to.
 * @example furthestStage(job) // 'interview'
 */
export function furthestStage(job: JobApplication): JobStage | undefined {
  if (!hasApplied(job)) return undefined;
  const ranks = job.statusChanges.map((change) => stageRank(change.status));
  return STAGES[Math.max(0, ...ranks)];
}

/**
 * True when the job reached the given stage or a later one.
 * @example reachedStage(job, 'interview')
 */
export function reachedStage(job: JobApplication, stage: JobStage): boolean {
  const furthest = furthestStage(job);
  return furthest !== undefined && STAGES.indexOf(furthest) >= STAGES.indexOf(stage);
}

/**
 * The earliest day the job left `saved`, or undefined when it never did.
 * @example appliedOn(job) // '2026-11-05'
 */
export function appliedOn(job: JobApplication): string | undefined {
  const days = job.statusChanges
    .filter((change) => change.status !== 'saved')
    .map((change) => change.on)
    .sort((a, b) => a.localeCompare(b));
  return days[0];
}

/**
 * The latest day any status change of the job happened on.
 * @example latestChangeDay(job) // '2026-11-05'
 */
export function latestChangeDay(job: JobApplication): string {
  return job.statusChanges.map((change) => change.on).reduce((a, b) => (a > b ? a : b), '');
}

/**
 * Counts the required skills of the job the user owns; desired skills do not count.
 * @example requirementMatch(job, new Set(['c#'])) // { met: 1, total: 2 }
 */
export function requirementMatch(
  job: WithRequirements,
  ownedKeys: ReadonlySet<string>,
): RequirementMatch {
  const required = job.requirements.filter((requirement) => requirement.level === 'required');
  const met = required.filter((requirement) => ownedKeys.has(skillKey(requirement.name)));
  return { met: met.length, total: required.length };
}
