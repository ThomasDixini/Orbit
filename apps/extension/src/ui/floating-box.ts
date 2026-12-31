import { translate } from './texts';

const STYLE = `
<style>
  :host { all: initial; color-scheme: dark; } :host([hidden]) { display: none; }
  section { position: fixed; left: 16px; bottom: 16px; z-index: 99999; width: 300px; padding: 14px;
    border-radius: 12px; background: #14181f; color: #eef2f7; font: 13px/1.45 system-ui, sans-serif;
    box-shadow: 0 8px 28px rgb(0 0 0 / 35%); }
  header, .row { display: flex; gap: 8px; align-items: center; justify-content: space-between; }
  strong { font-size: 14px; }
  select, button, textarea, input { font: inherit; border-radius: 8px; padding: 7px 10px;
    border: 1px solid #3a4454; background: #1e242e; color: #eef2f7; box-sizing: border-box; }
  select { flex: 1; min-width: 0; }
  button { cursor: pointer; }
  button:disabled { opacity: .45; cursor: not-allowed; }
  button.main { background: #38bdf8; border-color: #38bdf8; color: #06202e; font-weight: 600; }
  p { margin: 8px 0; } ul { margin: 8px 0 0; padding: 0; list-style: none; }
  li { padding: 4px 0; border-top: 1px solid #262e3a; color: #b8c2d0; overflow-wrap: anywhere; }
  [hidden] { display: none !important; }
</style>`;

/** A box of Orbit's shown over a site. Its own shadow root keeps the styles of the site out. */
export class FloatingBox {
  protected readonly host = document.createElement('div');
  private readonly root = this.host.attachShadow({ mode: 'open' });

  constructor(id: string, layout: string) {
    this.host.id = id;
    this.root.innerHTML = STYLE + layout;
    translate(this.root);
    document.body.append(this.host);
  }

  /** Shows or hides the whole box. */
  show(visible: boolean): void {
    this.host.hidden = !visible;
  }

  say(message: string): void {
    this.part('status').textContent = message;
  }

  /**
   * Moves the box into the window that is open, if any: LinkedIn opens its forms as a modal, and the browser
   * blocks every click outside a modal, so the buttons of the box would do nothing.
   */
  stayReachable(): void {
    const windows = document.querySelectorAll('dialog[open]');
    const home = windows[windows.length - 1] ?? document.body;
    if (this.host.parentElement !== home) home.append(this.host);
  }

  protected part<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.root.getElementById(id) as T;
  }

  protected on(id: string, act: () => void): void {
    this.part(id).addEventListener('click', act);
  }
}
