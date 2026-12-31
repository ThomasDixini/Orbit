import { linkedInJobId } from './sites';

/** A job of the list, as its card shows it. */
export interface JobCard {
  readonly id: string;
  readonly title: string;
  readonly company: string;
  readonly place: string;
  /** Where the company takes applications; undefined for a job applied to on LinkedIn itself. */
  readonly address?: string;
  /** Known only from a post: the title and the company are its words, until the page of the job tells its own. */
  readonly announced?: boolean;
  /** Why the extension leaves the job alone, when that is clear before opening it. */
  readonly obstacle?: SkipReason;
}

export type SkipReason =
  | 'newQuestions'
  | 'answerRefused'
  | 'formDidNotOpen'
  | 'declined'
  | 'formDidNotEnd'
  /** The company takes applications on a site whose form the extension does not know. */
  | 'unsupportedSite'
  /** The site asks for an account and nobody is signed in. */
  | 'signIn'
  /** The site asked to prove there is a person there, and nobody did it in time. */
  | 'humanCheck'
  /** The page of the job never answered, or left for a place the extension does not follow. */
  | 'siteDidNotAnswer'
  | 'closed'
  | 'alreadyApplied'
  /** The post announces several jobs, and only the user knows which one is theirs. */
  | 'severalJobs'
  /** The post asks for the resume by e-mail. */
  | 'byEmail'
  /** The job is on site, or partly, in a city that is not the user's. */
  | 'elsewhere';

/** What the user can still settle by applying themselves; a new question is settled by answering it. */
const LEFT_TO_THE_USER: ReadonlySet<SkipReason> = new Set([
  'answerRefused',
  'formDidNotOpen',
  'formDidNotEnd',
  'unsupportedSite',
  'signIn',
  'humanCheck',
  'siteDidNotAnswer',
  'severalJobs',
  'byEmail',
] as const);

/** How one application ended. */
export type Outcome =
  | { readonly kind: 'sent' }
  /** The send button was clicked, but the site never confirmed it. */
  | { readonly kind: 'unconfirmed' }
  | { readonly kind: 'stopped' }
  | {
      readonly kind: 'skipped';
      readonly reason: SkipReason;
      readonly details: readonly string[];
    };

export type StopReason =
  'listEnded' | 'dailyLimit' | 'stoppedByUser' | 'unconfirmed' | 'tooManyFailures';

export interface RunSummary {
  readonly sent: number;
  readonly skipped: number;
  readonly stoppedBy: StopReason;
}

/**
 * Whether the job takes applications on LinkedIn itself.
 * @example isOnLinkedIn({ ...job, address: 'https://jobs.lever.co/acme/1' }) // false
 */
export function isOnLinkedIn({ address }: JobCard): boolean {
  return address === undefined || linkedInJobId(address) !== undefined;
}

/**
 * Whether a job outside the list the user filtered is now the user's to finish or to check.
 * @example isLeftToTheUser(job, skipped('signIn')) // true for a job with an address
 */
export function isLeftToTheUser(job: JobCard, outcome: Outcome): boolean {
  if (job.address === undefined) return false;
  if (outcome.kind === 'skipped') return LEFT_TO_THE_USER.has(outcome.reason);
  return outcome.kind === 'unconfirmed';
}

/**
 * Whether no later run should try the job again. One the site did not confirm may have gone out.
 * @example isSettledBy({ kind: 'sent' }) // true
 */
export function isSettledBy(outcome: Outcome): boolean {
  if (outcome.kind !== 'skipped') return outcome.kind !== 'stopped';
  return outcome.reason === 'alreadyApplied' || outcome.reason === 'closed';
}

/**
 * Builds the outcome of a job left without an application.
 * @example skipped('newQuestions', ['Aceita viajar?']).kind // 'skipped'
 */
export function skipped(reason: SkipReason, details: readonly string[] = []): Outcome {
  return { kind: 'skipped', reason, details };
}
