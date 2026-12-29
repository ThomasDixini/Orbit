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

/** Writes a value the way typing does, so the page notices the change. */
export function writeValue(
  field: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  value: string,
): void {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')?.set;
  field.focus();
  setter?.call(field, value);
  field.dispatchEvent(new Event('input', { bubbles: true }));
  field.dispatchEvent(new Event('change', { bubbles: true }));
  field.blur();
}
