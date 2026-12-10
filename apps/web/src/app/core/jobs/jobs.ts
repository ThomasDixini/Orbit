/** Where a job was found. */
export type JobSource =
  'linkedIn' | 'gupy' | 'indeed' | 'glassdoor' | 'referral' | 'companySite' | 'other';

/** Where the work is done. */
export type JobWorkMode = 'remote' | 'hybrid' | 'onSite';

/** Where an application stands; `rejected` can follow any other status. */
export type JobStatus = 'saved' | 'applied' | 'inReview' | 'interview' | 'offer' | 'rejected';

/** Whether a skill is a must-have or a nice-to-have for the job. */
export type RequirementLevel = 'required' | 'desired';

/** Every source, in the order a picker lists them. */
export const SOURCES: readonly JobSource[] = [
  'linkedIn',
  'gupy',
  'indeed',
  'glassdoor',
  'referral',
  'companySite',
  'other',
];

/** Every work mode. */
export const WORK_MODES: readonly JobWorkMode[] = ['remote', 'hybrid', 'onSite'];

/** Every status, in board order. */
export const STATUSES: readonly JobStatus[] = [
  'saved',
  'applied',
  'inReview',
  'interview',
  'offer',
  'rejected',
];

/** Every requirement level. */
export const REQUIREMENT_LEVELS: readonly RequirementLevel[] = ['required', 'desired'];

/** A skill a job asks for. */
export interface JobRequirement {
  readonly name: string;
  readonly level: RequirementLevel;
}

/** Anything that lists skill requirements: a job in the funnel or a posting seen on the market. */
export interface WithRequirements {
  readonly requirements: readonly JobRequirement[];
}

/** The job entering a status on an ISO day (`yyyy-MM-dd`). */
export interface JobStatusChange {
  readonly status: JobStatus;
  readonly on: string;
}

/** A job application as the API stores it; timestamps are UTC ISO-8601 set by the API. */
export interface JobApplication {
  readonly id: string;
  readonly title: string;
  readonly company: string;
  readonly source: JobSource;
  readonly workMode: JobWorkMode;
  readonly url?: string;
  readonly notes: string;
  readonly requirements: readonly JobRequirement[];
  readonly status: JobStatus;
  readonly statusChanges: readonly JobStatusChange[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** What the user writes when saving a job; the initial status only counts for a new job. */
export interface JobDraft {
  readonly title: string;
  readonly company: string;
  readonly source: JobSource;
  readonly workMode: JobWorkMode;
  readonly url?: string;
  readonly notes?: string;
  readonly requirements: readonly JobRequirement[];
  readonly initialStatus: JobStatus;
  readonly on: string;
}

/** A skill the user already has. */
export interface OwnedSkill {
  readonly name: string;
  readonly key: string;
}

/** Longest title or company the API accepts, in characters. */
export const JOB_TEXT_MAX = 80;

/** Longest URL the API accepts, in characters. */
export const JOB_URL_MAX = 500;

/** Longest notes text the API accepts, in characters. */
export const JOB_NOTES_MAX = 4000;

/** Most requirements one job can list. */
export const JOB_REQUIREMENTS_MAX = 30;

/** Longest skill name the API accepts, in characters. */
export const SKILL_NAME_MAX = 40;

/**
 * Identity of a skill: trimmed, inner whitespace collapsed, lower-cased.
 * @example skillKey(' C#  ') // 'c#'
 */
export function skillKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}
