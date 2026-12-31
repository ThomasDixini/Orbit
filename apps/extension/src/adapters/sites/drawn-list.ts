import { foundOption } from '../../domain/places';
import { all, isShown, press, textOf, typeInto, waitFor } from '../page/dom';

/** How long to wait for a list to open and for a search to find something, in milliseconds. */
export interface ListWaits {
  readonly open: number;
  readonly search: number;
}

/** A list the site draws itself: it exists on the page only while it is open. */
export class DrawnList {
  constructor(
    private readonly list: HTMLElement,
    private readonly optionParts: string,
    private readonly waits: ListWaits,
  ) {}

  /**
   * Opens the list, reads its options and closes it; empty when they only show up by searching.
   * @example await new DrawnList(control, '[role=option]', waits).readOptions() // ['Sim', 'Não']
   */
  async readOptions(): Promise<readonly string[]> {
    const options = await this.open();
    const words = options.map(wordsOf);
    this.close();
    return words;
  }

  /** Picks the option with these words. */
  async pick(answer: string): Promise<void> {
    const options = await this.open();
    const option = options.find((candidate) => wordsOf(candidate) === answer);
    if (option === undefined) this.close();
    else option.click();
  }

  /** Types what to look for and picks the option it stands for; leaves the list empty when none is found. */
  async search(answer: string): Promise<void> {
    const others = new Set(this.shown());
    press(this.list);
    const box = await waitFor(() => this.searchBox(), this.waits.open);
    if (box !== undefined) look(box, answer.split(',')[0]);
    const found = await waitFor(() => {
      const options = this.shown().filter((option) => !others.has(option));
      const wanted = foundOption(options.map(wordsOf), answer);
      return options.find((option) => wordsOf(option) === wanted);
    }, this.waits.search);
    if (found === undefined) this.close();
    else press(found);
  }

  private async open(): Promise<HTMLElement[]> {
    const others = new Set(this.shown());
    press(this.list);
    const opened = await waitFor(() => {
      const options = this.shown().filter((option) => !others.has(option));
      return options.length === 0 ? undefined : options;
    }, this.waits.open);
    return opened ?? [];
  }

  private shown(): HTMLElement[] {
    return all<HTMLElement>(document, this.optionParts).filter(isShown);
  }

  private searchBox(): HTMLInputElement | undefined {
    if (this.list instanceof HTMLInputElement) return this.list;
    return this.list.querySelector<HTMLInputElement>('input:not([tabindex="-1"])') ?? undefined;
  }

  /** Some lists close when left, others at a click outside them. */
  private close(): void {
    (document.activeElement as HTMLElement | null)?.blur();
    document.body.click();
  }
}

/** Types what to look for. Lever searches at the key itself, and never at a value that only appears. */
function look(box: HTMLInputElement, words: string): void {
  box.dispatchEvent(new KeyboardEvent('keydown', { key: words.slice(-1), bubbles: true }));
  typeInto(box, words);
}

function wordsOf(option: Element): string {
  return option.getAttribute('aria-label') ?? textOf(option);
}
