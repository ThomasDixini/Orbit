import { wasReplaced } from '../adapters/chrome/extension-life';
import { text } from './texts';

/** Says why something failed, also on a page left behind by an update of the extension. */
export class Failures {
  // Read now: such a page cannot read its texts any more.
  private readonly reloadPage = text('reloadPage');

  /** @example panel.say(failures.explain(error)) */
  explain(error: unknown): string {
    if (wasReplaced()) return this.reloadPage;
    return text('failed', error instanceof Error ? error.message : String(error));
  }
}
