import { JobList } from '../../application/ports';
import { JobCard } from '../../domain/outcome';
import { all, textOf, waitFor } from '../page/dom';
import { companyAddress, readCard, saysApplied } from './job-parts';

const CARD_KEY = 'job-card-component-ref-';
const CARD = `[role=button][componentkey^="${CARD_KEY}"]`;
const NEXT_PAGE = '[data-testid="pagination-controls-next-button-visible"]';
const EASY_APPLY = /candidatura simplificada|easy apply/i;

/** How long to wait for more cards, a page or a job, in milliseconds. */
export interface ListWaits {
  readonly more: number;
  readonly page: number;
}

/** Which jobs of the results are of use. */
export interface ListScope {
  /** Also the jobs that send the candidate to the site of the company. */
  readonly everywhere: boolean;
  /** Whether nothing is left to do for a job; asked at each one, since a run settles jobs as it goes. */
  isDone(job: JobCard): Promise<boolean>;
}

const EASY_APPLY_ONLY: ListScope = { everywhere: false, isDone: async () => false };

/** The results of the search the user filtered on LinkedIn, across its pages, without the jobs already applied to. */
export class LinkedInJobList implements JobList {
  private readonly seen = new Set<string>();

  constructor(
    private readonly scope: ListScope = EASY_APPLY_ONLY,
    private readonly waits: ListWaits = { more: 2000, page: 12000 },
  ) {}

  async next(): Promise<JobCard | undefined> {
    for (;;) {
      const card = await this.nextCard();
      if (card === undefined) return undefined;
      const job = readCard(card, jobIdOf(card));
      this.seen.add(job.id);
      const shown = (await this.isOfUse(card, job)) ? await this.show(card, job) : undefined;
      // The address may give away a job already applied to from another announcement.
      if (shown !== undefined && !(await this.scope.isDone(shown))) return shown;
    }
  }

  private async isOfUse(card: Element, job: JobCard): Promise<boolean> {
    if (saysApplied(card) || (await this.scope.isDone(job))) return false;
    return this.scope.everywhere || EASY_APPLY.test(textOf(card));
  }

  private async nextCard(): Promise<HTMLElement | undefined> {
    const here = this.unseen() ?? (await this.unseenBelow());
    if (here !== undefined) return here;
    const next = document.querySelector<HTMLButtonElement>(NEXT_PAGE);
    if (next === null || next.disabled) return undefined;
    next.click();
    return waitFor(() => this.unseen(), this.waits.page);
  }

  private unseen(): HTMLElement | undefined {
    return all<HTMLElement>(document, CARD).find((card) => !this.seen.has(jobIdOf(card)));
  }

  /** The list draws its last cards only when they come into view. */
  private unseenBelow(): Promise<HTMLElement | undefined> {
    all<HTMLElement>(document, CARD).at(-1)?.scrollIntoView({ block: 'center' });
    return waitFor(() => this.unseen(), this.waits.more);
  }

  /** Opens the job beside the list and completes it with the address of its form; undefined when it has none. */
  private async show(card: HTMLElement, job: JobCard): Promise<JobCard | undefined> {
    const isEasyApply = EASY_APPLY.test(textOf(card));
    card.scrollIntoView({ block: 'center' });
    card.click();
    const panel = await waitFor(() => panelOf(job.id), this.waits.page);
    if (panel === undefined || saysApplied(panel)) return undefined;
    if (isEasyApply) return job;
    const address = await waitFor(() => companyAddress(panelOf(job.id)), this.waits.more);
    return address === undefined ? undefined : { ...job, address };
  }
}

/**
 * The side panel, once it shows this job and says whether one can still apply. Its boxes have no lasting name, so it
 * is the largest box around the job's link that holds no card of the list.
 */
function panelOf(jobId: string): Element | undefined {
  let panel = document.querySelector(`a[href*="/jobs/view/${jobId}"]`);
  while (panel?.parentElement?.querySelector(CARD) === null) {
    panel = panel.parentElement;
  }
  const settled = panel !== null && (saysApplied(panel) || panel.querySelector('button'));
  return settled ? (panel ?? undefined) : undefined;
}

function jobIdOf(card: Element): string {
  return (card.getAttribute('componentkey') ?? '').slice(CARD_KEY.length);
}
