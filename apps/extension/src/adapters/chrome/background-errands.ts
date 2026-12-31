import { ErrandNews, Errands } from '../../application/ports';
import { JobCard } from '../../domain/outcome';
import { Preset } from '../../domain/profile';
import { ExtensionMessage } from '../../messages';
import { sleep } from '../page/dom';

/** Asks the background for the applications on other pages: only it can open tabs. */
export class BackgroundErrands implements Errands {
  constructor(
    private readonly tell: (message: ExtensionMessage) => Promise<unknown>,
    private readonly everyMs = 1000,
  ) {}

  async begin(job: JobCard, preset: Preset): Promise<void> {
    await this.tell({ kind: 'beginErrand', job, presetId: preset.id });
  }

  async news(stopping: boolean): Promise<ErrandNews | undefined> {
    await sleep(this.everyMs);
    // Chrome's messages turn undefined into null.
    return ((await this.tell({ kind: 'errandNews', stopping })) as ErrandNews | null) ?? undefined;
  }
}
