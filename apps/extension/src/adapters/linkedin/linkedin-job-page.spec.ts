// @vitest-environment-options { "url": "https://www.linkedin.com/jobs/view/7/" }
import { beforeEach, describe, expect, it } from 'vitest';
import { ApplyToJob } from '../../application/apply-to-job';
import { JobCard, skipped } from '../../domain/outcome';
import { FakeJob, FakeLinkedIn } from '../../testing/fake-linkedin';
import { FakeApproval, FakeControl, PRESET, PROFILE } from '../../testing/fakes';
import { LinkedInJobPage, readJobPage } from './linkedin-job-page';

const WAITS = { short: 300, long: 300, settle: 1 };
const LEVER = 'https://jobs.lever.co/acme/1';
/** The jobs handed on to the page of their company. */
let handedOn: JobCard[];

function open(job: Partial<FakeJob>): FakeLinkedIn {
  const site = new FakeLinkedIn([[]]);
  site.openJobPage({ id: '7', company: 'Acme', ...job });
  return site;
}

function page(mayGoOn = true): LinkedInJobPage {
  return new LinkedInJobPage(async (job) => {
    if (mayGoOn) handedOn.push(job);
    return mayGoOn;
  }, WAITS);
}

async function apply(form: LinkedInJobPage) {
  const applyToJob = new ApplyToJob(form, new FakeApproval(), new FakeControl());
  return applyToJob.execute(await readJobPage(0), PRESET, PROFILE);
}

beforeEach(() => {
  handedOn = [];
  history.replaceState(null, '', '/jobs/view/7/');
});

describe('LinkedInJobPage', () => {
  it('applies with the form of LinkedIn', async () => {
    const site = open({ pages: [] });

    expect(await apply(page())).toEqual({ kind: 'sent' });
    expect(site.sent).toMatchObject([{ id: '7' }]);
  });

  it('goes on to the site of the company', async () => {
    open({ address: LEVER });

    await apply(page());

    expect(handedOn).toMatchObject([{ id: '7', company: 'Acme', address: LEVER }]);
  });

  it('says so when the next page never comes', async () => {
    open({ address: LEVER });

    expect(await apply(page())).toEqual(skipped('siteDidNotAnswer'));
  });

  it.each([
    ['https://careers.acme.com/1', true],
    [LEVER, false],
  ])('stays when the job is at %s and it may leave: %s', async (address, mayGoOn) => {
    open({ address });

    expect(await apply(page(mayGoOn))).toEqual(skipped('unsupportedSite'));
    expect(handedOn).toEqual([]);
  });

  it.each([
    [{ applied: true }, 'alreadyApplied'],
    [{ closed: true }, 'closed'],
  ] as const)('says why there is nothing to do: %o', async (job, reason) => {
    open(job);

    expect(await apply(page())).toEqual(skipped(reason));
  });

  it('is of use only on the page of a job', () => {
    open({});
    expect(page().isHere()).toBe(true);

    history.replaceState(null, '', '/jobs/view/7/apply/');

    expect(page().isHere()).toBe(false);
  });

  it.each([
    [{ applied: true }, 'sent'],
    [{}, 'unconfirmed'],
  ])('looks for the end of an application sent before the page loaded: %o', async (job, kind) => {
    open(job);

    expect(await page().endAfterSending()).toEqual({ kind });
  });
});

describe('readJobPage', () => {
  it('reads the job from the title of its page', async () => {
    document.title = '(3) Dev C# | Pleno | Acme | LinkedIn';

    expect(await readJobPage(0)).toEqual({
      id: '7',
      title: 'Dev C# | Pleno',
      company: 'Acme',
      place: '',
      address: 'https://www.linkedin.com/jobs/view/7/',
    });
  });
});
