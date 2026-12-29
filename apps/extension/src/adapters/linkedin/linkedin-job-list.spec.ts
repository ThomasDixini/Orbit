import { beforeEach, describe, expect, it } from 'vitest';
import { FakeJob, FakeLinkedIn } from '../../testing/fake-linkedin';
import { LinkedInJobList } from './linkedin-job-list';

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

    expect(await idsOf(new LinkedInJobList({ more: 10, page: 300 }))).toEqual(['1', '2', '3']);
  });

  it('skips the jobs already applied to and those without Easy Apply', async () => {
    new FakeLinkedIn([[job('1', { applied: true }), job('2', { easyApply: false }), job('3')]]);

    expect(await idsOf(new LinkedInJobList({ more: 10, page: 300 }))).toEqual(['3']);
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
