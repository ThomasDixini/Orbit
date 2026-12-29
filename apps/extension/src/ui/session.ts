import { waitFor } from '../adapters/linkedin/dom';
import { RunControl, SendApproval } from '../application/ports';
import { JobCard } from '../domain/outcome';

/** How long to rest between two jobs: at least, and up to how much more, in milliseconds. */
export interface Pause {
  readonly least: number;
  readonly extra: number;
}

/** One press of start: the user's stop button, the rests and the say before each send. */
export class Session implements RunControl, SendApproval {
  stopped = false;

  /** `ask` shows the filled form to the user; without it every application goes out by itself. */
  constructor(
    private readonly ask?: (job: JobCard) => Promise<boolean>,
    private readonly pause: Pause = { least: 4000, extra: 5000 },
  ) {}

  async pauseBetweenJobs(): Promise<void> {
    const rest = this.pause.least + Math.random() * this.pause.extra;
    await waitFor(() => this.stopped || undefined, rest);
  }

  async approves(job: JobCard): Promise<boolean> {
    return this.ask === undefined || this.ask(job);
  }
}
