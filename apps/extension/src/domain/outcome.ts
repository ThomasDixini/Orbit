/** A job of the list, as its card shows it. */
export interface JobCard {
  readonly id: string;
  readonly title: string;
  readonly company: string;
  readonly place: string;
}

export type SkipReason =
  'newQuestions' | 'answerRefused' | 'formDidNotOpen' | 'declined' | 'formDidNotEnd';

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
 * Builds the outcome of a job left without an application.
 * @example skipped('newQuestions', ['Aceita viajar?']).kind // 'skipped'
 */
export function skipped(reason: SkipReason, details: readonly string[] = []): Outcome {
  return { kind: 'skipped', reason, details };
}
