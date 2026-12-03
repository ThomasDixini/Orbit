import { JobSource, JobStatus, JobWorkMode, RequirementLevel } from './jobs';

/** English labels of the sources; the templates run them through the translator. */
export const SOURCE_LABELS: Readonly<Record<JobSource, string>> = {
  linkedIn: 'LinkedIn',
  gupy: 'Gupy',
  indeed: 'Indeed',
  glassdoor: 'Glassdoor',
  referral: 'Referral',
  companySite: 'Company site',
  other: 'Other site',
};

/** English labels of the work modes. */
export const WORK_MODE_LABELS: Readonly<Record<JobWorkMode, string>> = {
  remote: 'Remote',
  hybrid: 'Hybrid',
  onSite: 'On-site',
};

/** English labels of the statuses. */
export const STATUS_LABELS: Readonly<Record<JobStatus, string>> = {
  saved: 'Saved',
  applied: 'Submitted',
  inReview: 'In review',
  interview: 'Interview',
  offer: 'Offer',
  rejected: 'Rejected',
};

/** English labels of the requirement levels. */
export const LEVEL_LABELS: Readonly<Record<RequirementLevel, string>> = {
  required: 'Required',
  desired: 'Desired',
};
