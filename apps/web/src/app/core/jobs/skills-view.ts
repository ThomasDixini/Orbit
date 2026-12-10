import {
  SkillCoverage,
  SkillDemand,
  SkillPair,
  StudyPriority,
  skillCoverage,
  skillPairs,
  skillRanking,
  studyPriorities,
} from './skill-demand';
import { WithRequirements } from './jobs';

/** Most study priorities the Skills page lists. */
export const TOP_PRIORITIES = 5;

/** Most skill pairs the Skills page lists. */
export const TOP_PAIRS = 5;

/** Which jobs the Skills page considers: all of them or only where the user advanced. */
export type SkillsScope = 'all' | 'advanced';

/** What the Skills page adds up: the user's own jobs, or the postings seen on the market. */
export type SkillsBasis = 'funnel' | 'market';

/** Everything the Skills page shows, computed over the jobs it considers. */
export interface SkillsView {
  readonly coverage: SkillCoverage;
  readonly ranking: readonly SkillDemand[];
  readonly priorities: readonly StudyPriority[];
  /** The first priority; undefined when no skill is missing. */
  readonly biggestGap?: StudyPriority;
  readonly pairs: readonly SkillPair[];
}

/**
 * Computes what the Skills page shows from the jobs already filtered.
 * @example buildSkillsView(jobs, new Set(['c#'])).coverage.fullyMet // 1
 */
export function buildSkillsView(
  jobs: readonly WithRequirements[],
  ownedKeys: ReadonlySet<string>,
): SkillsView {
  const priorities = studyPriorities(jobs, ownedKeys).slice(0, TOP_PRIORITIES);
  return {
    coverage: skillCoverage(jobs, ownedKeys),
    ranking: skillRanking(jobs, ownedKeys),
    priorities,
    biggestGap: priorities[0],
    pairs: skillPairs(jobs).slice(0, TOP_PAIRS),
  };
}
