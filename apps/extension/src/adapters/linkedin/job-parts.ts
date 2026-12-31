import { JobCard } from '../../domain/outcome';
import { all, textOf } from '../page/dom';

// Such a job has a link in the place of the button, to a page of LinkedIn's that warns before leaving the site.
const COMPANY_SITE =
  'a[href*="/safety/go"][aria-label*="candidat" i],a[href*="/safety/go"][aria-label*="apply" i]';
const APPLIED = /candidatou-se|candidatura enviada|application submitted|\bapplied \d+ \w+ ago/i;

/** Whether LinkedIn says in this part of the page that the user applied to the job. */
export function saysApplied(part: Element | null | undefined): boolean {
  return APPLIED.test(textOf(part));
}

/** Where the company takes applications, read from the link itself: nothing has to be opened to know it. */
export function companyAddress(part: ParentNode | undefined): string | undefined {
  const link = part?.querySelector<HTMLAnchorElement>(COMPANY_SITE);
  return link ? addressBehind(link) : undefined;
}

/**
 * The address behind LinkedIn's warning page, or the link's own when it leads straight there.
 * @example addressBehind(link) // 'https://acme.inhire.app/vagas/1'
 */
export function addressBehind(link: HTMLAnchorElement): string {
  const { pathname, searchParams } = new URL(link.href);
  const behind = pathname.startsWith('/safety/go') ? searchParams.get('url') : null;
  return behind ?? link.href;
}

/** Reads a job from its card, which looks the same in the results of a search and below a post. */
export function readCard(card: Element, id: string): JobCard {
  // The span for screen readers adds "Selecionada," or "(Vaga verificada)" to the title.
  const title = textOf(card.querySelector('span[aria-hidden=true]') ?? card.querySelector('span'));
  const [company = '', place = ''] = all(card, 'p')
    .filter((line) => line.querySelector('span') === null)
    .map(textOf)
    .filter(Boolean);
  return { id, title, company, place };
}
