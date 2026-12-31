import {
  isOnLinkedIn,
  JobCard,
  Outcome,
  RunSummary,
  SkipReason,
  StopReason,
} from '../domain/outcome';
import { Preset, Profile } from '../domain/profile';
import { JobApplier, JobList, RunControl, RunJournal } from './ports';

// A form that does not open three times in a row is the site refusing (its daily limit) or a changed page.
const MAX_FAILURES_IN_A_ROW = 3;
const NEVER_OPENED: ReadonlySet<SkipReason> = new Set([
  'unsupportedSite',
  'severalJobs',
  'byEmail',
  'elsewhere',
] as const);

/** What the user chose before pressing start. */
export interface RunOrder {
  readonly preset: Preset;
  readonly profile: Profile;
  readonly dailyLimit: number;
}

/** Applies to the jobs of the list the user filtered, one after the other. */
export class ApplyToList {
  private sent = 0;
  private skipped = 0;
  private failuresInARow = 0;
  private needsRest = false;

  constructor(
    private readonly jobs: JobList,
    private readonly applier: JobApplier,
    private readonly journal: RunJournal,
    private readonly control: RunControl,
  ) {}

  /**
   * Runs until the list ends, the day's limit is reached, the user stops it or the site stops answering.
   * @example (await applyToList.execute({ preset, profile, dailyLimit: 30 })).stoppedBy // 'listEnded'
   */
  async execute(order: RunOrder): Promise<RunSummary> {
    let stoppedBy: StopReason | undefined;
    while (stoppedBy === undefined) {
      stoppedBy = await this.applyToNext(order);
    }
    return { sent: this.sent, skipped: this.skipped, stoppedBy };
  }

  private async applyToNext(order: RunOrder): Promise<StopReason | undefined> {
    if (this.control.stopped) return 'stoppedByUser';
    if ((await this.journal.sentToday()) >= order.dailyLimit) return 'dailyLimit';
    const job = await this.jobs.next();
    if (job === undefined) return 'listEnded';
    if (await this.stoppedWhileResting()) return 'stoppedByUser';
    const { job: described, outcome } = await this.applier.execute(
      job,
      order.preset,
      order.profile,
    );
    await this.journal.record(described, order.preset, outcome);
    this.count(described, outcome);
    return this.stopReasonAfter(described, outcome);
  }

  /** Rests after each job whose form was opened, and only once there is another, so nothing waits at the end. */
  private async stoppedWhileResting(): Promise<boolean> {
    if (this.needsRest) await this.control.pauseBetweenJobs();
    return this.control.stopped;
  }

  private count(job: JobCard, outcome: Outcome): void {
    const reason = outcome.kind === 'skipped' ? outcome.reason : undefined;
    if (outcome.kind === 'sent') this.sent += 1;
    if (outcome.kind === 'skipped') this.skipped += 1;
    this.needsRest = reason === undefined || !NEVER_OPENED.has(reason);
    // The page of one company says nothing about whether LinkedIn still takes applications.
    if (!isOnLinkedIn(job)) return;
    this.failuresInARow = reason === 'formDidNotOpen' ? this.failuresInARow + 1 : 0;
  }

  private stopReasonAfter(job: JobCard, outcome: Outcome): StopReason | undefined {
    if (outcome.kind === 'unconfirmed' && isOnLinkedIn(job)) return 'unconfirmed';
    if (outcome.kind === 'stopped') return 'stoppedByUser';
    return this.failuresInARow >= MAX_FAILURES_IN_A_ROW ? 'tooManyFailures' : undefined;
  }
}
