import { parseIsoDate, isoDate } from '../calendar/date-label';
import { JobRequirement, JobSource, JobWorkMode, skillKey } from './jobs';

/** The career level a posting asks for. */
export type Seniority = 'unspecified' | 'intern' | 'junior' | 'mid' | 'senior' | 'lead';

/** The time a salary amount pays for. */
export type PayPeriod = 'hour' | 'month' | 'year';

/** The pay a posting states, in whole units of its currency. */
export interface SalaryRange {
  readonly min: number;
  readonly max: number;
  /** ISO 4217 code, such as BRL. */
  readonly currency: string;
  readonly period: PayPeriod;
}

/**
 * A job seen on the market, recorded by the OpenBot scout whether or not the user goes after it. A job in
 * the funnel made from it has the same id.
 */
export interface JobPosting {
  readonly id: string;
  readonly title: string;
  readonly company: string;
  readonly source: JobSource;
  readonly workMode: JobWorkMode;
  readonly seniority: Seniority;
  /** ISO 3166 code in upper case, such as BR. */
  readonly country: string;
  /** ISO 639-1 code in lower case, such as pt. */
  readonly language: string;
  readonly url?: string;
  readonly summary: string;
  readonly salary?: SalaryRange;
  readonly requirements: readonly JobRequirement[];
  /** The day the posting was first seen (`yyyy-MM-dd`). */
  readonly seenOn: string;
  /** Equal for the same job published on two sites. */
  readonly duplicateKey: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Which part of the market to look at: everything, jobs hiring in Brazil, or jobs abroad. */
export type MarketRegion = 'all' | 'brazil' | 'abroad';

/** Every region, in the order the filter lists them. */
export const MARKET_REGIONS: readonly MarketRegion[] = ['all', 'brazil', 'abroad'];

/** The periods, in days, the market can be looked at over. */
export const MARKET_PERIODS: readonly number[] = [30, 90, 365];

/** The period the market opens on. */
export const DEFAULT_MARKET_PERIOD = 30;

const BRAZIL = 'BR';

/**
 * The first day of a period of `days` days that ends today.
 * @example marketSince('2026-12-09', 30) // '2026-11-10'
 */
export function marketSince(today: string, days: number): string {
  const first = parseIsoDate(today);
  first.setDate(first.getDate() - (days - 1));
  return isoDate(first);
}

/**
 * The postings of a region, one per job. A job seen on two sites counts once, as its first posting in the
 * list enriched by the other copies (see mergeDuplicates); its first posting's country places it.
 * @example marketSample(postings, 'abroad').every((posting) => posting.country !== 'BR') // true
 */
export function marketSample(
  postings: readonly JobPosting[],
  region: MarketRegion,
): readonly JobPosting[] {
  return mergeDuplicates(postings).filter((posting) => isInRegion(posting, region));
}

/**
 * One posting per duplicate key, in the order of the first copies. Each keeps its first copy's fields, and
 * takes the skills of every copy (required if any copy requires it), the first salary any copy states and
 * the first seniority that is not unspecified, since one site often shows less than another.
 * @example mergeDuplicates([onLinkedIn, onCareersPage]).length // 1
 */
export function mergeDuplicates(postings: readonly JobPosting[]): readonly JobPosting[] {
  const byKey = new Map<string, JobPosting>();
  for (const posting of postings) {
    const first = byKey.get(posting.duplicateKey);
    byKey.set(posting.duplicateKey, first ? withCopy(first, posting) : withCopy(posting));
  }
  return [...byKey.values()];
}

function withCopy(first: JobPosting, copy?: JobPosting): JobPosting {
  return {
    ...first,
    seniority: first.seniority === 'unspecified' && copy ? copy.seniority : first.seniority,
    salary: first.salary ?? copy?.salary,
    requirements: mergedRequirements([...first.requirements, ...(copy?.requirements ?? [])]),
  };
}

/** Each skill once, in first-seen order and spelling, required if any listing requires it. */
function mergedRequirements(requirements: readonly JobRequirement[]): readonly JobRequirement[] {
  const byKey = new Map<string, JobRequirement>();
  for (const requirement of requirements) {
    const key = skillKey(requirement.name);
    const known = byKey.get(key);
    if (!known) byKey.set(key, requirement);
    else if (requirement.level === 'required') byKey.set(key, { ...known, level: 'required' });
  }
  return [...byKey.values()];
}

function isInRegion(posting: JobPosting, region: MarketRegion): boolean {
  if (region === 'all') return true;
  return (posting.country === BRAZIL) === (region === 'brazil');
}
