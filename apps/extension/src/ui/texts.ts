/**
 * A text of the interface in the browser's language.
 * @example text('sentToday', '3') // '3 enviadas hoje'
 */
export function text(key: string, ...values: string[]): string {
  return chrome.i18n.getMessage(key, values);
}

/** Fills every element that names its text with `data-text`. */
export function translate(root: ParentNode): void {
  for (const element of root.querySelectorAll<HTMLElement>('[data-text]')) {
    element.textContent = text(element.dataset['text'] ?? '');
  }
}
