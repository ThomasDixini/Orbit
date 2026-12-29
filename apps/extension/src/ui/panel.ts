import { JobCard, Outcome, RunSummary } from '../domain/outcome';
import { Preset } from '../domain/profile';
import { LogEntry } from '../domain/run-log';
import { text, translate } from './texts';

const LISTED_JOBS = 5;
const LAYOUT = `
<style>
  :host { all: initial; } :host([hidden]) { display: none; }
  section { position: fixed; left: 16px; bottom: 16px; z-index: 99999; width: 300px; padding: 14px;
    border-radius: 12px; background: #14181f; color: #eef2f7; font: 13px/1.45 system-ui, sans-serif;
    box-shadow: 0 8px 28px rgb(0 0 0 / 35%); }
  header, .row { display: flex; gap: 8px; align-items: center; justify-content: space-between; }
  strong { font-size: 14px; }
  select, button { font: inherit; border-radius: 8px; padding: 7px 10px; border: 1px solid #3a4454; }
  select { flex: 1; min-width: 0; background: #1e242e; color: inherit; }
  button { cursor: pointer; background: #1e242e; color: inherit; }
  button:disabled { opacity: .45; cursor: not-allowed; }
  button.main { background: #38bdf8; border-color: #38bdf8; color: #06202e; font-weight: 600; }
  p { margin: 8px 0; } ul { margin: 8px 0 0; padding: 0; list-style: none; }
  li { padding: 4px 0; border-top: 1px solid #262e3a; color: #b8c2d0; overflow-wrap: anywhere; }
  [hidden] { display: none; }
</style>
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

/** The box shown over LinkedIn's job search. Its own shadow root keeps LinkedIn's styles out. */
export class Panel {
  private readonly host = document.createElement('div');
  private readonly root = this.host.attachShadow({ mode: 'open' });
  private decide: (send: boolean) => void = () => undefined;

  constructor(actions: PanelActions) {
    this.host.id = 'orbit-panel';
    this.root.innerHTML = LAYOUT;
    translate(this.root);
    this.on('start', () => actions.start(this.part<HTMLSelectElement>('preset').value));
    this.on('stop', () => actions.stop());
    this.on('options', () => actions.openOptions());
    this.on('send', () => this.decided(true));
    this.on('skip', () => this.decided(false));
    document.body.append(this.host);
  }

  /** Shows or hides the whole panel. */
  show(visible: boolean): void {
    this.host.hidden = !visible;
    this.stayReachable();
  }

  /**
   * Moves the panel into the window that is open, if any: LinkedIn opens its form as a modal, and the browser
   * blocks every click outside a modal, so stop and send would do nothing.
   */
  stayReachable(): void {
    const windows = document.querySelectorAll('dialog[open]');
    const home = windows[windows.length - 1] ?? document.body;
    if (this.host.parentElement !== home) home.append(this.host);
  }

  offer(presets: readonly Preset[]): void {
    const options = presets.map((preset) => new Option(preset.name, preset.id));
    this.part('preset').replaceChildren(...options);
    this.part<HTMLButtonElement>('start').disabled = presets.length === 0;
    this.say(text(presets.length === 0 ? 'noPresets' : 'ready'));
  }

  say(message: string): void {
    this.part('status').textContent = message;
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

  private part<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.root.getElementById(id) as T;
  }

  private on(id: string, act: () => void): void {
    this.part(id).addEventListener('click', act);
  }
}

function describe(outcome: Outcome): string {
  if (outcome.kind !== 'skipped') return text(outcome.kind);
  return [text(outcome.reason), ...outcome.details].join(' · ');
}
