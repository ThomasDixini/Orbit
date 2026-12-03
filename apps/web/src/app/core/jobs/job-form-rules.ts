import {
  JOB_REQUIREMENTS_MAX,
  JOB_URL_MAX,
  JobRequirement,
  SKILL_NAME_MAX,
  skillKey,
} from './jobs';

/**
 * True when the skill can join the requirements: it has a name within the limit, is not listed
 * yet (by key) and the job has room for one more.
 * @example canAddRequirement([{ name: 'C#', level: 'required' }], ' c# ') // false
 */
export function canAddRequirement(requirements: readonly JobRequirement[], name: string): boolean {
  const key = skillKey(name);
  if (key === '' || name.trim().length > SKILL_NAME_MAX) return false;
  if (requirements.length >= JOB_REQUIREMENTS_MAX) return false;
  return !requirements.some((requirement) => skillKey(requirement.name) === key);
}

/**
 * True for an empty link or an absolute http(s) address within the length limit, as the API accepts.
 * @example isAcceptableLink('https://acme.test/jobs/1') // true
 */
export function isAcceptableLink(link: string): boolean {
  const trimmed = link.trim();
  if (trimmed === '') return true;
  if (trimmed.length > JOB_URL_MAX) return false;
  return /^https?:\/\/[^\s/]+/i.test(trimmed) && URL.canParse(trimmed);
}
