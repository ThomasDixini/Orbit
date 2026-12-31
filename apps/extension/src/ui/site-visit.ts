import { tell } from '../adapters/chrome/background-messages';
import { ChromeStore } from '../adapters/chrome/chrome-store';
import { StoredJournal } from '../adapters/chrome/stored-journal';
import { SiteWatch } from '../adapters/sites/site-form';
import { ApplyToJob } from '../application/apply-to-job';
import { Errand } from '../application/errand-desk';
import { ApplicationForm } from '../application/ports';
import { JobCard, Outcome, skipped } from '../domain/outcome';
import { Preset, Profile } from '../domain/profile';
import { Failures } from './failures';
import { Panel } from './panel';
import { Session } from './session';
import { text } from './texts';

const BEAT_MS = 2000;

/** The form of a job that has a page of its own. */
export interface VisitedForm extends ApplicationForm {
  /** Whether the open page is that of a job one can apply to. */
  isHere(): boolean;
  /** How an application ended whose send button was pressed before this page loaded. */
  endAfterSending(): Promise<Outcome>;
}

/** The page of one job: on the site of its company, or on LinkedIn. */
export class SiteVisit implements SiteWatch {
  private readonly failures = new Failures();
  private readonly panel: Panel;
  private session: Session | undefined;
  private pressedSend = false;
  private readonly form: VisitedForm;

  constructor(
    private readonly store: ChromeStore,
    makeForm: (watch: SiteWatch) => VisitedForm,
    private readonly readJob: () => Promise<JobCard>,
    panelId?: string,
  ) {
    this.form = makeForm(this);
    this.panel = new Panel(
      {
        start: (presetId) => void this.start(presetId),
        stop: () => this.stop(),
        openOptions: () => void tell({ kind: 'openOptions' }),
      },
      panelId,
    );
    this.panel.show(false);
  }

  get stopped(): boolean {
    return this.session?.stopped === true;
  }

  /** Goes on with the application this page is here for; without one, it is the user's to start. */
  async begin(): Promise<void> {
    const errand = (await tell({ kind: 'myErrand' })) as Errand | null | undefined;
    if (errand && errand.outcome === undefined) {
      this.pressedSend = errand.sending;
      await this.work(await this.described(errand), errand.presetId);
    } else {
      this.panel.offer((await this.store.settings()).presets, 'readyHere');
    }
  }

  /** Shows the panel while it is of use: on the page of a job, and during an application wherever it goes. */
  showWhereUseful(): void {
    this.panel.show(this.session !== undefined || this.form.isHere());
  }

  async sending(): Promise<void> {
    this.pressedSend = true;
    await tell({ kind: 'beat', sending: true });
  }

  needsPerson(): void {
    this.panel.say(text('needsPerson'));
  }

  /** A job known only from a post gets its own words, which this page has. */
  private async described({ job, sending }: Errand): Promise<JobCard> {
    if (job.announced !== true || sending) return job;
    const { title, company, place } = await this.readJob();
    const described = { id: job.id, address: job.address, title, company, place };
    await tell({ kind: 'describeErrand', job: described });
    return described;
  }

  private async start(presetId: string): Promise<void> {
    if (this.session !== undefined) return;
    try {
      const job = await this.readJob();
      this.pressedSend = false;
      await tell({ kind: 'adoptErrand', job, presetId });
      await this.work(job, presetId);
    } catch (error) {
      this.panel.say(this.failures.explain(error));
    }
  }

  private stop(): void {
    if (this.session !== undefined) this.session.stopped = true;
    this.panel.say(text('stopping'));
    this.panel.decided(false);
  }

  private async work(job: JobCard, presetId: string): Promise<void> {
    const { presets, profile, reviewBeforeSend } = await this.store.settings();
    const preset = presets.find((candidate) => candidate.id === presetId);
    if (preset === undefined) return this.giveUp();
    this.session = new Session(
      reviewBeforeSend ? (asked) => this.panel.askToSend(asked) : undefined,
    );
    this.panel.show(true);
    this.panel.running(true);
    this.panel.say(text('applyingHere', job.company));
    const beating = setInterval(() => void this.beat(), BEAT_MS);
    const outcome = await this.apply(job, preset, profile);
    clearInterval(beating);
    await this.tellEnd(job, preset, outcome);
    this.session = undefined;
    this.panel.running(false);
  }

  /** The user removed the preset meanwhile: whoever sent this page still has to hear of it. */
  private async giveUp(): Promise<void> {
    this.panel.say(text('noPresets'));
    await tell({ kind: 'endErrand', outcome: { kind: 'stopped' } });
  }

  /** An error half way is an end too: the list is waiting for one. */
  private async apply(job: JobCard, preset: Preset, profile: Profile): Promise<Outcome> {
    const session = this.session ?? new Session();
    try {
      if (this.pressedSend) return await this.form.endAfterSending();
      return await new ApplyToJob(this.form, session, session).execute(job, preset, profile);
    } catch (error) {
      if (this.pressedSend) return { kind: 'unconfirmed' };
      return skipped('formDidNotEnd', [this.failures.explain(error)]);
    }
  }

  private async tellEnd(job: JobCard, preset: Preset, outcome: Outcome): Promise<void> {
    const journal = new StoredJournal(
      this.store,
      (application) => tell({ kind: 'record', application }),
      (entry) => this.panel.list(entry),
    );
    await journal.record(job, preset, outcome);
    this.panel.say(text('siteEnded'));
    await tell({ kind: 'endErrand', outcome });
  }

  private async beat(): Promise<void> {
    const goOn = await tell({ kind: 'beat', sending: this.pressedSend });
    if (goOn === false) this.stop();
  }
}
