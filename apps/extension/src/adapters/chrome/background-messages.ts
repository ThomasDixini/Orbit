import { ExtensionMessage } from '../../messages';

/** Asks the background for something and answers what it replied. */
export async function tell(message: ExtensionMessage): Promise<unknown> {
  return chrome.runtime.sendMessage(message);
}
