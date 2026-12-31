import { JobCard, RunSummary } from '../domain/outcome';
import { Preset } from '../domain/profile';
import { LogEntry } from '../domain/run-log';
import { FloatingBox } from './floating-box';
import { describe } from './outcome-text';
import { text } from './texts';

const LISTED_JOBS = 5;
const LAYOUT = `
<section aria-label="Orbit">
  <header><strong>Orbit</strong><button id="options" data-text="openOptions"></button></header>
  <p class="row"><select id="preset"></select>
    <button id="start" class="main" data-text="start"></button>
    <button id="stop" data-text="stop" hidden></button></p>
  <p id="status" role="status"></p>
  <p id="review" class="row" hidden><button id="send" class="main" data-text="send"></button>
    <button id="skip" data-text="skip"></button></p>
  <ul id="log"></ul>
</section>`;

/** What the user can do from the panel. */
export interface PanelActions {
  start(presetId: string): void;
  stop(): void;
  openOptions(): void;
}

/** The box shown over LinkedIn's job search and the job pages of the companies. */
export class Panel extends FloatingBox {
  private decide: (send: boolean) => void = () => undefined;

  constructor(actions: PanelActions, id = 'orbit-panel') {
    super(id, LAYOUT);
    this.on('start', () => actions.start(this.part<HTMLSelectElement>('preset').value));
    this.on('stop', () => actions.stop());
    this.on('options', () => actions.openOptions());
    this.on('send', () => this.decided(true));
    this.on('skip', () => this.decided(false));
  }

  /** Shows or hides the panel, always within reach of the user: a run goes on while LinkedIn's form is open. */
  override show(visible: boolean): void {
    super.show(visible);
    this.stayReachable();
  }

  /** Offers the presets; `ready` names the text that says what start does on this page. */
  offer(presets: readonly Preset[], ready = 'ready'): void {
    const options = presets.map((preset) => new Option(preset.name, preset.id));
    this.part('preset').replaceChildren(...options);
    this.part<HTMLButtonElement>('start').disabled = presets.length === 0;
    this.say(text(presets.length === 0 ? 'noPresets' : ready));
  }

  running(running: boolean): void {
    this.part('start').hidden = running;
    this.part('stop').hidden = !running;
    this.part<HTMLSelectElement>('preset').disabled = running;
  }

  /** Waits for the user to send or skip the filled application. */
  askToSend(job: JobCard): Promise<boolean> {
    this.stayReachable();
    this.say(text('reviewIt', job.title, job.company));
    this.part('review').hidden = false;
    return new Promise((resolve) => {
      this.decide = resolve;
    });
  }

  /** Answers the open question, if any; stopping the run counts as not sending. */
  decided(send: boolean): void {
    this.part('review').hidden = true;
    this.decide(send);
  }

  list({ job, outcome }: LogEntry): void {
    const line = document.createElement('li');
    line.textContent = `${job.company}: ${describe(outcome)}`;
    const lines = this.part('log');
    lines.prepend(line);
    while (lines.children.length > LISTED_JOBS) lines.lastElementChild?.remove();
  }

  finish(summary: RunSummary): void {
    const counts = text('summary', String(summary.sent), String(summary.skipped));
    this.say(`${text(summary.stoppedBy)} ${counts}`);
  }
}
