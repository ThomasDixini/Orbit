import { JobCard, Outcome, SkipReason } from '../../domain/outcome';
import { linkedInJobAddress, linkedInJobId, siteOf } from '../../domain/sites';
import { sleep, textOf, waitFor } from '../page/dom';
import { companyAddress, saysApplied } from './job-parts';
import { applyControl, FormWaits, LinkedInForm } from './linkedin-form';

// The form LinkedIn opens over a search has an address below this one.
const JOB_PAGE = /^\/jobs\/view\/[^/]+\/?$/;
const CLOSED = /não aceita mais candidaturas|no longer accepting applications/i;

/** Goes on to the page of the company with the application of this job; false when the user wants none there. */
export type WayOut = (job: JobCard) => Promise<boolean>;

/** The page LinkedIn gives to one job, where the jobs of posts are applied to. */
export class LinkedInJobPage extends LinkedInForm {
  constructor(
    private readonly goOn: WayOut,
    waits?: FormWaits,
  ) {
    super(waits);
  }

  /** Whether the open page is that of a job one can apply to. */
  isHere(): boolean {
    const id = linkedInJobId(location.href);
    if (id === undefined || !JOB_PAGE.test(location.pathname)) return false;
    return applyControl(id) !== undefined || companyAddress(document) !== undefined;
  }

  /** Opens the form or, when the company takes applications elsewhere, leaves this page for the one of its form. */
  override async open(job: JobCard): Promise<SkipReason | undefined> {
    const first = await waitFor(() => arrival(job), this.waits.long);
    if (first === undefined) return 'formDidNotOpen';
    if (first === 'form') return super.open(job);
    return typeof first === 'string' ? first : this.leave({ ...job, address: first.address });
  }

  /** How an application ended whose send button was pressed before this page loaded. */
  async endAfterSending(): Promise<Outcome> {
    const applied = () => saysApplied(document.querySelector('main')) || undefined;
    return { kind: (await waitFor(applied, this.waits.long)) === true ? 'sent' : 'unconfirmed' };
  }

  private async leave(job: JobCard): Promise<SkipReason> {
    if (siteOf(job.address ?? '') === undefined || !(await this.goOn(job)))
      return 'unsupportedSite';
    // The next page takes over from here, unless it never comes.
    await sleep(this.waits.long);
    return 'siteDidNotAnswer';
  }
}

/**
 * The job of the open page, read from its title: "Dev .NET | Acme | LinkedIn".
 * @example (await readJobPage()).company // 'Acme'
 */
export async function readJobPage(waitMs = 10_000): Promise<JobCard> {
  const parts = () => document.title.replace(/^\(\d+\)\s*/, '').split(' | ');
  await waitFor(() => parts().length > 2 || undefined, waitMs);
  const [company = '', ...title] = parts().slice(0, -1).reverse();
  const id = linkedInJobId(location.href) ?? '';
  return {
    id,
    title: title.reverse().join(' | '),
    company,
    place: '',
    address: linkedInJobAddress(id),
  };
}

/** What the page turned out to be: a job with a form here, one whose form is elsewhere, or why there is none. */
function arrival(job: JobCard): 'form' | SkipReason | { readonly address: string } | undefined {
  if (applyControl(job.id) !== undefined) return 'form';
  const address = companyAddress(document);
  if (address !== undefined) return { address };
  const page = document.querySelector('main');
  if (saysApplied(page)) return 'alreadyApplied';
  return CLOSED.test(textOf(page)) ? 'closed' : undefined;
}
