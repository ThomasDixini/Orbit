import { Outcome, RunSummary, StopReason } from '../domain/outcome';
import { Preset, Profile } from '../domain/profile';
import { ApplyToJob } from './apply-to-job';
import { JobList, RunControl, RunJournal } from './ports';

// A form that does not open three times in a row is the site refusing (its daily limit) or a changed page.
const MAX_FAILURES_IN_A_ROW = 3;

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
  private started = false;

  constructor(
    private readonly jobs: JobList,
    private readonly applyToJob: ApplyToJob,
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
    const outcome = await this.applyToJob.execute(job, order.preset, order.profile);
    await this.journal.record(job, order.preset, outcome);
    this.count(outcome);
    return this.stopReasonAfter(outcome);
  }

  /** Rests before every job but the first, so nothing waits once the list ended. */
  private async stoppedWhileResting(): Promise<boolean> {
    if (this.started) await this.control.pauseBetweenJobs();
    this.started = true;
    return this.control.stopped;
  }

  private count(outcome: Outcome): void {
    if (outcome.kind === 'sent') this.sent += 1;
    if (outcome.kind === 'skipped') this.skipped += 1;
    const failed = outcome.kind === 'skipped' && outcome.reason === 'formDidNotOpen';
    this.failuresInARow = failed ? this.failuresInARow + 1 : 0;
  }

  private stopReasonAfter(outcome: Outcome): StopReason | undefined {
    if (outcome.kind === 'unconfirmed') return 'unconfirmed';
    if (outcome.kind === 'stopped') return 'stoppedByUser';
    return this.failuresInARow >= MAX_FAILURES_IN_A_ROW ? 'tooManyFailures' : undefined;
  }
}
