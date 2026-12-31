import { PostWindow } from '../../application/post-ports';
import { PageFile } from '../../domain/page-file';
import { all, textOf, waitFor } from '../page/dom';
import { offerFile } from '../page/file-handoff';
import { pickMoment } from './schedule-picker';

const START = 'draft-text-replaceable-component';
const EDITOR = '[componentkey="ShareBox_textEditor"]';
const MEDIA_ICON = '#image-outline-medium';
const CLOCK_ICON = '#clock-outline-medium';
const ATTACHED = '#ShareBoxpreviewCard img';
const SCHEDULED_FOR = '[componentkey^="scheduleDateTimeSharebox"]';

/** How long to wait for LinkedIn, in milliseconds: for its windows, and for uploads and the publishing itself. */
export interface WindowWaits {
  readonly window: number;
  readonly upload: number;
}

const DEFAULT_WAITS: WindowWaits = { window: 15000, upload: 45000 };

/** LinkedIn's "Criar publicação" window, as seen on 2026-12-29. */
export class LinkedInPostWindow implements PostWindow {
  constructor(private readonly waits: WindowWaits = DEFAULT_WAITS) {}

  async open(): Promise<boolean> {
    if (lastDialog() !== undefined) return false;
    document.getElementById(START)?.closest<HTMLElement>('[role=button]')?.click();
    return this.sees(() => editor() !== undefined);
  }

  /** Replaces what the window holds: LinkedIn may open it with a draft the user saved before. */
  async write(text: string): Promise<boolean> {
    editor()?.focus();
    // Typing for the page's editor: it ignores a changed DOM, and pasting drops the blank lines.
    document.execCommand('selectAll');
    document.execCommand('insertText', false, text);
    return this.sees(() => letters(editor()?.textContent) === letters(text));
  }

  async attach(image: PageFile): Promise<boolean> {
    offerFile(image);
    controlOf(MEDIA_ICON)?.click();
    // The picture opens in an editor of its own, over this window.
    const next = await waitFor(() => this.pictureButton(), this.waits.upload);
    next?.click();
    return this.sees(() => composer()?.querySelector(ATTACHED) != null, this.waits.upload);
  }

  async schedule(on: Date): Promise<boolean> {
    controlOf(CLOCK_ICON)?.click();
    if (!(await pickMoment(on, lastDialog))) return false;
    return this.sees(() => textOf(composer()?.querySelector(SCHEDULED_FOR)) !== '');
  }

  async send(): Promise<boolean> {
    const button = await waitFor(() => enabled(lastButton(composer())), this.waits.upload);
    button?.click();
    return button !== undefined && this.sees(() => composer() === undefined, this.waits.upload);
  }

  private pictureButton(): HTMLButtonElement | undefined {
    const dialog = lastDialog();
    const isPicture = dialog?.querySelector('img') != null && dialog.querySelector(EDITOR) === null;
    return isPicture ? enabled(lastButton(dialog)) : undefined;
  }

  private async sees(look: () => boolean, timeout = this.waits.window): Promise<boolean> {
    return (await waitFor(() => look() || undefined, timeout)) === true;
  }
}

function lastDialog(): HTMLElement | undefined {
  return all<HTMLElement>(document, 'dialog[open]').pop();
}

/** The window itself, also while another one is over it. */
function composer(): HTMLElement | undefined {
  return all<HTMLElement>(document, 'dialog[open]').find((open) => open.querySelector(EDITOR));
}

function editor(): HTMLElement | undefined {
  return composer()?.querySelector<HTMLElement>(EDITOR) ?? undefined;
}

function controlOf(icon: string): HTMLElement | undefined {
  return (
    composer()?.querySelector(icon)?.closest<HTMLElement>('button,a,[role=button]') ?? undefined
  );
}

/** The main button of every window of LinkedIn's comes last. */
function lastButton(dialog: HTMLElement | undefined): HTMLButtonElement | undefined {
  return dialog && all<HTMLButtonElement>(dialog, 'button').pop();
}

function enabled(button: HTMLButtonElement | undefined): HTMLButtonElement | undefined {
  return button?.disabled === false ? button : undefined;
}

/** The text without spaces: the editor keeps each line in a paragraph of its own. */
function letters(text: string | null | undefined): string {
  return (text ?? '').replace(/\s/g, '');
}
