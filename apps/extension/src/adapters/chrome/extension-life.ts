/**
 * Whether the browser updated, reloaded or removed the extension after this page was opened. The panel of such a
 * page is still there, but nothing of the browser's extension API answers it any more.
 * @example if (wasReplaced()) panel.say('Reload this page');
 */
export function wasReplaced(): boolean {
  const runtime = chrome.runtime as typeof chrome.runtime | undefined;
  return runtime?.id === undefined;
}
