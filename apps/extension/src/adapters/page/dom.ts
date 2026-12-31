const POLL_MS = 150;

/** Waits the given time. */
export function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * Looks again and again until something is found; undefined when the time runs out.
 * @example await waitFor(() => document.querySelector('dialog') ?? undefined, 5000)
 */
export async function waitFor<T>(
  look: () => T | undefined,
  timeoutMs: number,
): Promise<T | undefined> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const found = look();
    if (found !== undefined) return found;
    if (Date.now() >= deadline) return undefined;
    await sleep(POLL_MS);
  }
}

/**
 * The text of an element on one line; empty when there is no element.
 * @example textOf(document.querySelector('h2')) // 'Candidate-se à empresa Acme'
 */
export function textOf(element: Element | null | undefined): string {
  return (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** The elements that match, in page order. */
export function all<T extends Element>(root: ParentNode, selector: string): T[] {
  return [...root.querySelectorAll<T>(selector)];
}

/** The first button whose whole text matches. */
export function buttonNamed(root: ParentNode, name: RegExp): HTMLButtonElement | undefined {
  return all<HTMLButtonElement>(root, 'button').find((button) => name.test(textOf(button)));
}

/** A field that holds what is typed or picked. */
export type ValueField = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/** Types a value and stays in the field, as someone who still looks at what a search finds. */
export function typeInto(field: ValueField, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')?.set;
  field.focus();
  setter?.call(field, value);
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Writes a value the way typing does, so the page notices the change. */
export function writeValue(field: ValueField, value: string): void {
  typeInto(field, value);
  field.dispatchEvent(new Event('change', { bubbles: true }));
  field.blur();
}

/**
 * Whether the user sees an element. Pages keep other steps, menus and messages hidden in place.
 * @example isShown(document.querySelector('.error')!) // false until something goes wrong
 */
export function isShown(element: Element): boolean {
  // jsdom draws nothing, so there only the page's own mark tells.
  if (typeof element.checkVisibility !== 'function') return element.closest('[hidden]') === null;
  return element.checkVisibility({ visibilityProperty: true });
}

/** Presses an element with the whole sequence of the mouse: some lists open at its start, others at its end. */
export function press(element: Element): void {
  for (const type of ['pointerdown', 'mousedown', 'mouseup', 'click']) {
    element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }));
  }
}
