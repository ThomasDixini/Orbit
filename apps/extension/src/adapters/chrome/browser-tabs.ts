import { Errand, ErrandBook, SiteTabs } from '../../application/errand-desk';
import { JobCard } from '../../domain/outcome';
import { formAddress } from '../../domain/sites';

/** The tabs of this browser. */
export class BrowserTabs implements SiteTabs {
  async open(job: JobCard): Promise<number> {
    if (job.address === undefined)
      throw new Error(`Expected the address of job ${job.id}, received none`);
    // In front of the user: browsers slow down pages nobody looks at, and some checks need a person.
    const tab = await chrome.tabs.create({ url: formAddress(job.address), active: true });
    if (tab.id === undefined) throw new Error(`Expected a tab for ${job.address}, received none`);
    return tab.id;
  }

  async leave(tab: number, home: number): Promise<void> {
    // The user may have closed either of them.
    await chrome.tabs.update(home, { active: true }).catch(() => undefined);
    await chrome.tabs.remove(tab).catch(() => undefined);
  }
}

/** Keeps the errands until the browser closes, which also closes their tabs. */
export class SessionErrandBook implements ErrandBook {
  async all(): Promise<readonly Errand[]> {
    const { errands } = await chrome.storage.session.get({ errands: [] });
    return errands as readonly Errand[];
  }

  async replace(errands: readonly Errand[]): Promise<void> {
    await chrome.storage.session.set({ errands });
  }
}
