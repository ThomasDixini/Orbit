import { JobCard, Outcome, skipped } from '../domain/outcome';
import { ErrandNews } from './ports';

const SILENCE_MS = 45_000;

/** An application under way on the page of a company. */
export interface Errand {
  readonly job: JobCard;
  readonly presetId: string;
  /** The tab of the job's page. */
  readonly tab: number;
  /** The tab of the list that asked for it; undefined when the user started it on the job's page itself. */
  readonly home?: number;
  /** The last time the job's page gave a sign of life, in milliseconds. */
  readonly heardAt: number;
  /** The page pressed the send button, so the application may be out even if nothing else is heard. */
  readonly sending: boolean;
  readonly stopping: boolean;
  readonly outcome?: Outcome;
}

/** The tabs of the browser. */
export interface SiteTabs {
  /** Opens the page of a job in front of the user and answers its tab. */
  open(job: JobCard): Promise<number>;
  /** Closes the page of the job and shows the list again. */
  leave(tab: number, home: number): Promise<void>;
}

/** Where the errands are kept: the background forgets everything else whenever it rests. */
export interface ErrandBook {
  all(): Promise<readonly Errand[]>;
  replace(errands: readonly Errand[]): Promise<void>;
}

/** Runs the applications on other sites for the pages that ask: each has a tab, and its page tells how it went. */
export class ErrandDesk {
  private last: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly tabs: SiteTabs,
    private readonly book: ErrandBook,
    private readonly now: () => number = Date.now,
  ) {}

  /** Opens the job's page for the list on the tab `home`. */
  begin(job: JobCard, presetId: string, home: number): Promise<void> {
    return this.inTurn(async () => {
      const tab = await this.tabs.open(job);
      const others = (await this.book.all()).filter((errand) => errand.home !== home);
      await this.book.replace([...others, { ...this.started(job, presetId, tab), home }]);
    });
  }

  /** Follows an application the user started on the job's own page, which may load again half way. */
  adopt(job: JobCard, presetId: string, tab: number): Promise<void> {
    return this.inTurn(async () => {
      const others = (await this.book.all()).filter((errand) => errand.tab !== tab);
      await this.book.replace([...others, this.started(job, presetId, tab)]);
    });
  }

  /** The errand of the page on this tab, if it is there for one. */
  errandOf(tab: number): Promise<Errand | undefined> {
    return this.change(tab, (errand) => ({ ...errand, heardAt: this.now() }));
  }

  /**
   * Takes a sign of life of the page, and answers whether it should go on.
   * @example if (!(await desk.beat(tab, false))) session.stopped = true;
   */
  async beat(tab: number, sending: boolean): Promise<boolean> {
    const errand = await this.change(tab, (known) => ({
      ...known,
      heardAt: this.now(),
      sending: known.sending || sending,
    }));
    return errand?.stopping !== true;
  }

  /** Takes what the page tells of its job, for the list and for the page the application may go on to. */
  async describe(tab: number, job: JobCard): Promise<void> {
    await this.change(tab, (known) => ({ ...known, job }));
  }

  /** Keeps how the application ended. One started on the job's own page is over; a list still has to hear of it. */
  async end(tab: number, outcome: Outcome): Promise<void> {
    const errand = await this.change(tab, (known) => ({ ...known, outcome }));
    if (errand?.home === undefined) await this.forget(tab);
    else await this.tabs.leave(tab, errand.home);
  }

  /** The user closed the tab of an application. */
  async closed(tab: number): Promise<void> {
    const errand = await this.change(tab, (known) => ({
      ...known,
      outcome: known.outcome ?? withoutNews(known),
    }));
    if (errand?.home === undefined) await this.forget(tab);
  }

  /** What the list on the tab `home` has to know: the end of its application, or undefined while it goes on. */
  async news(home: number, stopping: boolean): Promise<ErrandNews | undefined> {
    const errand = (await this.book.all()).find((known) => known.home === home);
    if (errand === undefined) return { outcome: skipped('siteDidNotAnswer') };
    const outcome = errand.outcome ?? (this.isSilent(errand) ? withoutNews(errand) : undefined);
    if (outcome === undefined) {
      if (stopping) await this.change(errand.tab, (known) => ({ ...known, stopping }));
      return undefined;
    }
    await this.forget(errand.tab);
    if (errand.outcome === undefined) await this.tabs.leave(errand.tab, home);
    return { job: errand.job, outcome };
  }

  private isSilent(errand: Errand): boolean {
    return this.now() - errand.heardAt > SILENCE_MS;
  }

  private started(job: JobCard, presetId: string, tab: number): Errand {
    return { job, presetId, tab, heardAt: this.now(), sending: false, stopping: false };
  }

  private change(tab: number, update: (errand: Errand) => Errand): Promise<Errand | undefined> {
    return this.inTurn(async () => {
      const errands = await this.book.all();
      const found = errands.find((errand) => errand.tab === tab);
      if (found === undefined) return undefined;
      const updated = update(found);
      await this.book.replace(errands.map((errand) => (errand === found ? updated : errand)));
      return updated;
    });
  }

  private forget(tab: number): Promise<void> {
    return this.inTurn(async () =>
      this.book.replace((await this.book.all()).filter((errand) => errand.tab !== tab)),
    );
  }

  // One at a time: the page of a job asks for its errand before the tab that was opened for it is written down.
  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const turn = this.last.then(work);
    this.last = turn.catch(() => undefined);
    return turn;
  }
}

/** How to count an application nothing more is heard of: once its send button was pressed, it may be out. */
function withoutNews(errand: Errand): Outcome {
  if (errand.sending) return { kind: 'unconfirmed' };
  return errand.stopping ? { kind: 'stopped' } : skipped('siteDidNotAnswer');
}
