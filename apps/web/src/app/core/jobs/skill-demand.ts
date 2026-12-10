import { requirementMatch } from './job-progress';
import { RequirementLevel, WithRequirements, skillKey } from './jobs';

/** How much the jobs ask for one skill. */
export interface SkillDemand {
  readonly key: string;
  /** Spelling of the first occurrence in job order. */
  readonly name: string;
  readonly requiredIn: number;
  readonly desiredIn: number;
  /** Jobs that list the skill at any level. */
  readonly jobs: number;
  /** Jobs that list the skill over all jobs; 0 when there are no jobs. */
  readonly share: number;
  readonly owned: boolean;
}

/** A skill missing from the user's set, weighted for study. */
export interface StudyPriority {
  readonly skill: SkillDemand;
  readonly weight: number;
}

/** Two skills that appear together in `count` jobs; names are in alphabetical order. */
export interface SkillPair {
  readonly first: string;
  readonly second: string;
  readonly count: number;
}

/** How well the user's skills cover the required skills of the jobs. */
export interface SkillCoverage {
  readonly average: number;
  readonly fullyMet: number;
  readonly considered: number;
  readonly distinctSkills: number;
  readonly ownedDistinct: number;
}

interface SkillOfJob {
  readonly key: string;
  readonly name: string;
  readonly level: RequirementLevel;
}

/**
 * Every skill the jobs ask for, most wanted first (jobs, then required count, then name).
 * @example skillRanking(jobs, new Set(['c#']))[0] // { key: 'c#', name: 'C#', requiredIn: 3, ... }
 */
export function skillRanking(
  jobs: readonly WithRequirements[],
  ownedKeys: ReadonlySet<string>,
): readonly SkillDemand[] {
  const byKey = new Map<string, SkillDemand>();
  for (const job of jobs) {
    for (const skill of skillsOf(job)) {
      byKey.set(skill.key, countIn(byKey.get(skill.key), skill, ownedKeys));
    }
  }
  return [...byKey.values()].map((demand) => withShare(demand, jobs.length)).sort(byDemand);
}

/**
 * The ranked skills the user does not own, in ranking order.
 * @example missingSkills(jobs, owned).map((skill) => skill.name) // ['Docker']
 */
export function missingSkills(
  jobs: readonly WithRequirements[],
  ownedKeys: ReadonlySet<string>,
): readonly SkillDemand[] {
  return skillRanking(jobs, ownedKeys).filter((skill) => !skill.owned);
}

/**
 * Missing skills weighted 2 per job that requires them and 1 per job that desires them.
 * @example studyPriorities(jobs, owned)[0].weight // 5
 */
export function studyPriorities(
  jobs: readonly WithRequirements[],
  ownedKeys: ReadonlySet<string>,
): readonly StudyPriority[] {
  return missingSkills(jobs, ownedKeys)
    .map((skill) => ({ skill, weight: 2 * skill.requiredIn + skill.desiredIn }))
    .sort((a, b) => b.weight - a.weight || a.skill.name.localeCompare(b.skill.name));
}

/**
 * Pairs of skills listed by the same job, most frequent first.
 * @example skillPairs(jobs)[0] // { first: 'C#', second: 'SQL', count: 3 }
 */
export function skillPairs(jobs: readonly WithRequirements[]): readonly SkillPair[] {
  const names = new Map(skillRanking(jobs, new Set()).map((skill) => [skill.key, skill.name]));
  const counts = new Map<string, SkillPair>();
  for (const job of jobs) {
    for (const pair of pairsOf(skillsOf(job), names)) {
      const id = `${pair.first}\u0000${pair.second}`;
      counts.set(id, { ...pair, count: (counts.get(id)?.count ?? 0) + 1 });
    }
  }
  return [...counts.values()].sort(
    (a, b) =>
      b.count - a.count || a.first.localeCompare(b.first) || a.second.localeCompare(b.second),
  );
}

/**
 * How much of the required skills the user covers; a job without required skills counts as fully met.
 * @example skillCoverage(jobs, owned).average // 0.75
 */
export function skillCoverage(
  jobs: readonly WithRequirements[],
  ownedKeys: ReadonlySet<string>,
): SkillCoverage {
  const shares = jobs.map((job) => coveredShare(job, ownedKeys));
  const ranking = skillRanking(jobs, ownedKeys);
  return {
    average:
      shares.length === 0 ? 0 : shares.reduce((sum, share) => sum + share, 0) / shares.length,
    fullyMet: shares.filter((share) => share === 1).length,
    considered: jobs.length,
    distinctSkills: ranking.length,
    ownedDistinct: ranking.filter((skill) => skill.owned).length,
  };
}

function coveredShare(job: WithRequirements, ownedKeys: ReadonlySet<string>): number {
  const { met, total } = requirementMatch(job, ownedKeys);
  return total === 0 ? 1 : met / total;
}

/** The distinct skills of one job; a skill listed twice counts once, as required if either says so. */
function skillsOf(job: WithRequirements): readonly SkillOfJob[] {
  const byKey = new Map<string, SkillOfJob>();
  for (const requirement of job.requirements) {
    const key = skillKey(requirement.name);
    const known = byKey.get(key);
    if (known?.level === 'required') continue;
    byKey.set(key, { key, name: known?.name ?? requirement.name, level: requirement.level });
  }
  return [...byKey.values()];
}

function countIn(
  known: SkillDemand | undefined,
  skill: SkillOfJob,
  ownedKeys: ReadonlySet<string>,
): SkillDemand {
  const requiredIn = (known?.requiredIn ?? 0) + (skill.level === 'required' ? 1 : 0);
  const desiredIn = (known?.desiredIn ?? 0) + (skill.level === 'desired' ? 1 : 0);
  return {
    key: skill.key,
    name: known?.name ?? skill.name.trim(),
    requiredIn,
    desiredIn,
    jobs: requiredIn + desiredIn,
    share: 0,
    owned: ownedKeys.has(skill.key),
  };
}

function withShare(demand: SkillDemand, totalJobs: number): SkillDemand {
  return { ...demand, share: totalJobs === 0 ? 0 : demand.jobs / totalJobs };
}

function pairsOf(
  skills: readonly SkillOfJob[],
  displayNames: ReadonlyMap<string, string>,
): readonly Omit<SkillPair, 'count'>[] {
  const names = skills
    .map((skill) => displayNames.get(skill.key) ?? skill.name)
    .sort((a, b) => a.localeCompare(b));
  return names.flatMap((first, index) =>
    names.slice(index + 1).map((second) => ({ first, second })),
  );
}

function byDemand(a: SkillDemand, b: SkillDemand): number {
  return b.jobs - a.jobs || b.requiredIn - a.requiredIn || a.name.localeCompare(b.name);
}
