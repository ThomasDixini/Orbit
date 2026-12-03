import { FunnelStep, JobSearchSummary, offers, summarizeJobSearch } from './job-search-summary';
import { SourceStats, bestRespondingSource, sourceStats } from './job-sources';
import { JobApplication, JobSource } from './jobs';
import { RecentMove, recentMoves } from './recent-moves';
import { SkillDemand, missingSkills, skillRanking } from './skill-demand';

/** Most skills the Dashboard chart lists. */
export const DASHBOARD_SKILLS_LIMIT = 9;

/** Most missing skills the Dashboard suggests studying. */
export const DASHBOARD_MISSING_LIMIT = 4;

/** Most recent moves the Dashboard lists. */
export const DASHBOARD_MOVES_LIMIT = 6;

/** English labels of the funnel steps; "Sent" because "Applied" already means something else in the app. */
export const FUNNEL_LABELS: Readonly<Record<FunnelStep['step'], string>> = {
  applied: 'Sent',
  responded: 'Responded',
  interview: 'Reached interview',
  offer: 'Offer',
};

/** One bar of the funnel; `percent` is the share of the applied jobs, 0 to 100. */
export interface FunnelRow {
  readonly step: FunnelStep['step'];
  readonly label: string;
  readonly count: number;
  readonly percent: number;
}

/** The site with the best response rate. */
export interface BestSource {
  readonly source: JobSource;
  readonly percent: number;
}

/** One bar of the skills chart; `percent` is the share of the jobs that ask for the skill. */
export interface SkillBar {
  readonly key: string;
  readonly name: string;
  readonly percent: number;
  readonly owned: boolean;
}

/** One row of the sources table; `barPercent` is relative to the source with most jobs. */
export interface SourceRow {
  readonly source: JobSource;
  readonly jobs: number;
  readonly barPercent: number;
  /** Undefined when nothing was applied to through the site, so there is no rate to show. */
  readonly responsePercent: number | undefined;
}

/** How many offers are standing and at which companies. */
export interface OffersView {
  readonly count: number;
  readonly companies: readonly string[];
}

/** Everything the Dashboard shows, computed from the jobs and the owned skills. */
export interface DashboardView {
  readonly summary: JobSearchSummary;
  readonly funnel: readonly FunnelRow[];
  readonly bestSource: BestSource | undefined;
  readonly skills: readonly SkillBar[];
  readonly missing: readonly SkillDemand[];
  readonly sources: readonly SourceRow[];
  readonly moves: readonly RecentMove[];
  readonly offers: OffersView;
}

/**
 * A share between 0 and 1 as a whole percentage.
 * @example toPercent(0.256) // 26
 */
export function toPercent(share: number): number {
  return Math.round(share * 100);
}

/**
 * The upper-case first letter of a company, for its avatar; empty for a blank name.
 * @example companyInitial(' acme') // 'A'
 */
export function companyInitial(company: string): string {
  return company.trim().charAt(0).toUpperCase();
}

/**
 * Day and month of an ISO day in the locale, with no year.
 * @example dayAndMonthLabel('2026-11-01', 'en-US') // 'November 1'
 */
export function dayAndMonthLabel(isoDay: string, locale: string): string {
  const [year, month, day] = isoDay.split('-').map(Number);
  return new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric' }).format(
    new Date(year, month - 1, day),
  );
}

/**
 * Computes everything the Dashboard shows.
 * @example buildDashboardView(jobs, new Set(['c#'])).skills[0].name // 'C#'
 */
export function buildDashboardView(
  jobs: readonly JobApplication[],
  ownedKeys: ReadonlySet<string>,
): DashboardView {
  const summary = summarizeJobSearch(jobs);
  return {
    summary,
    funnel: summary.funnel.map(toFunnelRow),
    bestSource: toBestSource(bestRespondingSource(jobs)),
    skills: skillRanking(jobs, ownedKeys).slice(0, DASHBOARD_SKILLS_LIMIT).map(toSkillBar),
    missing: missingSkills(jobs, ownedKeys).slice(0, DASHBOARD_MISSING_LIMIT),
    sources: toSourceRows(sourceStats(jobs)),
    moves: recentMoves(jobs, DASHBOARD_MOVES_LIMIT),
    offers: toOffersView(jobs),
  };
}

function toFunnelRow(step: FunnelStep): FunnelRow {
  return {
    step: step.step,
    label: FUNNEL_LABELS[step.step],
    count: step.count,
    percent: toPercent(step.share),
  };
}

/** A site that no one answered is not "the one with most answers", so it is left out. */
function toBestSource(stats: SourceStats | undefined): BestSource | undefined {
  if (stats === undefined || stats.responded === 0) return undefined;
  return { source: stats.source, percent: toPercent(stats.responseRate) };
}

function toSkillBar(skill: SkillDemand): SkillBar {
  return {
    key: skill.key,
    name: skill.name,
    percent: toPercent(skill.share),
    owned: skill.owned,
  };
}

function toSourceRows(stats: readonly SourceStats[]): readonly SourceRow[] {
  const most = Math.max(0, ...stats.map((row) => row.jobs));
  return stats.map((row) => ({
    source: row.source,
    jobs: row.jobs,
    barPercent: most === 0 ? 0 : Math.round((row.jobs / most) * 100),
    responsePercent: row.applied === 0 ? undefined : toPercent(row.responseRate),
  }));
}

function toOffersView(jobs: readonly JobApplication[]): OffersView {
  const standing = offers(jobs);
  return { count: standing.length, companies: standing.map((job) => job.company) };
}
