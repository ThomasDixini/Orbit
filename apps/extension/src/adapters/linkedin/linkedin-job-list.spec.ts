import { beforeEach, describe, expect, it } from 'vitest';
import { FakeJob, FakeLinkedIn } from '../../testing/fake-linkedin';
import { LinkedInJobList, ListScope } from './linkedin-job-list';

const WAITS = { more: 10, page: 300 };
const EVERYWHERE: ListScope = { everywhere: true, isDone: async () => false };
const ADDRESS = 'https://acme.inhire.app/vagas/1/dev?source=linkedin';

const job = (id: string, changes: Partial<FakeJob> = {}): FakeJob => ({
  id,
  company: `Company ${id}`,
  ...changes,
});

async function idsOf(list: LinkedInJobList): Promise<string[]> {
  const ids: string[] = [];
  for (let card = await list.next(); card !== undefined; card = await list.next())
    ids.push(card.id);
  return ids;
}

// jsdom draws nothing, so it has no scrolling.
beforeEach(() => {
  Element.prototype.scrollIntoView = () => undefined;
});

describe('LinkedInJobList', () => {
  it('goes through every page of results', async () => {
    new FakeLinkedIn([[job('1'), job('2')], [job('3')]]);

    expect(await idsOf(new LinkedInJobList(undefined, WAITS))).toEqual(['1', '2', '3']);
  });

  it('skips the jobs already applied to and those without Easy Apply', async () => {
    new FakeLinkedIn([[job('1', { applied: true }), job('2', { easyApply: false }), job('3')]]);

    expect(await idsOf(new LinkedInJobList(undefined, WAITS))).toEqual(['3']);
  });

  it('answers where the company takes applications, when asked for every job', async () => {
    new FakeLinkedIn([[job('1', { address: ADDRESS })]]);

    expect(await new LinkedInJobList(EVERYWHERE, WAITS).next()).toMatchObject({
      id: '1',
      address: ADDRESS,
    });
  });

  it('passes over a job of a company when only Easy Apply is wanted', async () => {
    new FakeLinkedIn([[job('1', { address: ADDRESS }), job('2')]]);

    expect(await idsOf(new LinkedInJobList(undefined, WAITS))).toEqual(['2']);
  });

  it('passes over a second announcement of a job settled during the run', async () => {
    const settled: (string | undefined)[] = [];
    const isDone: ListScope['isDone'] = async ({ address }) => settled.includes(address);
    new FakeLinkedIn([[job('1', { address: ADDRESS }), job('2', { address: ADDRESS })]]);
    const list = new LinkedInJobList({ everywhere: true, isDone }, WAITS);

    settled.push((await list.next())?.address);

    expect(await list.next()).toBeUndefined();
  });

  it('passes over the jobs that are done, known by their number or their address', async () => {
    const isDone: ListScope['isDone'] = async ({ id, address }) =>
      id === '1' || address === ADDRESS;
    new FakeLinkedIn([[job('1'), job('2', { address: ADDRESS }), job('3')]]);

    expect(await idsOf(new LinkedInJobList({ everywhere: true, isDone }, WAITS))).toEqual(['3']);
  });

  it('reads the title without what is meant for screen readers', async () => {
    new FakeLinkedIn([[job('1')]]);

    expect(await new LinkedInJobList().next()).toEqual({
      id: '1',
      title: 'Dev 1',
      company: 'Company 1',
      place: 'Brasil (Remoto)',
    });
  });
});
