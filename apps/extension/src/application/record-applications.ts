/** A sent application, with what Orbit keeps about it. */
export interface SentApplication {
  readonly jobId: string;
  readonly title: string;
  readonly company: string;
  readonly place: string;
  readonly resumeName: string;
  /** The page of the job on the company's site; undefined when it was applied to on LinkedIn. */
  readonly address?: string;
  /** The local day it was sent, as yyyy-MM-dd. */
  readonly on: string;
}

/** The jobs tracked in Orbit. */
export interface OrbitJobs {
  /** The job's status, or undefined when Orbit does not know the job. */
  statusOf(jobId: string): Promise<string | undefined>;
  create(application: SentApplication): Promise<void>;
  markApplied(jobId: string, on: string): Promise<void>;
}

/** The applications Orbit has not received yet. */
export interface PendingApplications {
  all(): Promise<readonly SentApplication[]>;
  replace(pending: readonly SentApplication[]): Promise<void>;
}

/** Tells Orbit about each application, keeping it until Orbit answers: Orbit may be closed during a run. */
export class RecordApplications {
  private last: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly orbit: OrbitJobs,
    private readonly pending: PendingApplications,
  ) {}

  /**
   * Keeps the application and delivers everything that is waiting.
   * @example await recordApplications.record(application) // 0 when Orbit has them all
   */
  record(application: SentApplication): Promise<number> {
    return this.inTurn(async () => {
      const waiting = await this.pending.all();
      await this.pending.replace([...waiting, application]);
      return this.deliver();
    });
  }

  /**
   * Delivers what is waiting and answers how many are left.
   * @example await recordApplications.flush() // 2 while Orbit is closed
   */
  flush(): Promise<number> {
    return this.inTurn(() => this.deliver());
  }

  // One at a time: two deliveries at once would write over each other's list.
  private inTurn(work: () => Promise<number>): Promise<number> {
    const turn = this.last.then(work);
    this.last = turn.catch(() => undefined);
    return turn;
  }

  private async deliver(): Promise<number> {
    const waiting = [...(await this.pending.all())];
    while (waiting.length > 0 && (await this.accepted(waiting[0]))) {
      waiting.shift();
      await this.pending.replace(waiting);
    }
    return waiting.length;
  }

  private async accepted(application: SentApplication): Promise<boolean> {
    try {
      const status = await this.orbit.statusOf(application.jobId);
      if (status === undefined) await this.orbit.create(application);
      if (status === 'saved') await this.orbit.markApplied(application.jobId, application.on);
      return true;
    } catch {
      return false;
    }
  }
}
