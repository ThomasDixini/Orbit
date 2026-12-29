import { JobList } from '../../application/ports';
import { JobCard } from '../../domain/outcome';
import { all, textOf, waitFor } from './dom';

const CARD_KEY = 'job-card-component-ref-';
const CARD = `[role=button][componentkey^="${CARD_KEY}"]`;
const NEXT_PAGE = '[data-testid="pagination-controls-next-button-visible"]';
const EASY_APPLY = /candidatura simplificada|easy apply/i;
const APPLIED = /candidatou-se|candidatura enviada|application submitted|\bapplied \d+ \w+ ago/i;

/** How long to wait for more cards, a page or a job, in milliseconds. */
export interface ListWaits {
  readonly more: number;
  readonly page: number;
}

/** The results of the search the user filtered on LinkedIn, across its pages, without the jobs already applied to. */
export class LinkedInJobList implements JobList {
  private readonly seen = new Set<string>();

  constructor(private readonly waits: ListWaits = { more: 2000, page: 12000 }) {}

  async next(): Promise<JobCard | undefined> {
    for (;;) {
      const card = await this.nextCard();
      if (card === undefined) return undefined;
      const job = readCard(card);
      this.seen.add(job.id);
      if (isOpenToApply(card) && (await this.show(card, job.id))) return job;
    }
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

  private async show(card: HTMLElement, jobId: string): Promise<boolean> {
    card.scrollIntoView({ block: 'center' });
    card.click();
    const panel = await waitFor(() => panelOf(jobId), this.waits.page);
    return panel !== undefined && !APPLIED.test(textOf(panel));
  }
}

function isOpenToApply(card: Element): boolean {
  const words = textOf(card);
  return EASY_APPLY.test(words) && !APPLIED.test(words);
}

/**
 * The side panel, once it shows this job and says whether one can still apply. Its boxes have no lasting name, so it
 * is the largest box around the job's link that holds no card of the list.
 */
function panelOf(jobId: string): Element | undefined {
  let panel = document.querySelector(`a[href*="/jobs/view/${jobId}"]`);
  while (panel?.parentElement && panel.parentElement.querySelector(CARD) === null) {
    panel = panel.parentElement;
  }
  const settled = panel !== null && (APPLIED.test(textOf(panel)) || panel.querySelector('button'));
  return settled ? (panel ?? undefined) : undefined;
}

function jobIdOf(card: Element): string {
  return (card.getAttribute('componentkey') ?? '').slice(CARD_KEY.length);
}

function readCard(card: Element): JobCard {
  // The span for screen readers adds "Selecionada," or "(Vaga verificada)" to the title.
  const title = textOf(card.querySelector('span[aria-hidden=true]') ?? card.querySelector('span'));
  const [company = '', place = ''] = all(card, 'p')
    .filter((line) => line.querySelector('span') === null)
    .map(textOf)
    .filter(Boolean);
  return { id: jobIdOf(card), title, company, place };
}
