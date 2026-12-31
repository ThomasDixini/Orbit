import { beforeEach, describe, expect, it } from 'vitest';
import { JobCard, skipped } from '../domain/outcome';
import { jobCard } from '../testing/fakes';
import { Errand, ErrandBook, ErrandDesk, SiteTabs } from './errand-desk';

const [HOME, SITE] = [1, 7];
const JOB: JobCard = { ...jobCard('1'), address: 'https://jobs.lever.co/acme/1' };

class FakeTabs implements SiteTabs {
  readonly calls: string[] = [];

  async open(job: JobCard): Promise<number> {
    this.calls.push(`open ${job.address}`);
    return SITE;
  }

  async leave(tab: number, home: number): Promise<void> {
    this.calls.push(`leave ${tab} for ${home}`);
  }
}

class FakeBook implements ErrandBook {
  private errands: readonly Errand[] = [];

  async all(): Promise<readonly Errand[]> {
    return this.errands;
  }

  async replace(errands: readonly Errand[]): Promise<void> {
    this.errands = errands;
  }
}

let tabs: FakeTabs;
let book: FakeBook;
let time: number;
let desk: ErrandDesk;

beforeEach(() => {
  [tabs, book, time] = [new FakeTabs(), new FakeBook(), 0];
  desk = new ErrandDesk(tabs, book, () => time);
});

describe('ErrandDesk', () => {
  it('opens the page of the job and tells the list how it ended', async () => {
    await desk.begin(JOB, 'dotnet', HOME);
    expect(await desk.news(HOME, false)).toBeUndefined();

    await desk.end(SITE, { kind: 'sent' });

    expect(await desk.news(HOME, false)).toEqual({ job: JOB, outcome: { kind: 'sent' } });
    expect(tabs.calls).toEqual([`open ${JOB.address}`, `leave ${SITE} for ${HOME}`]);
    expect(await book.all()).toEqual([]);
  });

  it('knows the errand of a page that asks while its tab is still being opened', async () => {
    const opening = desk.begin(JOB, 'dotnet', HOME);

    expect(await desk.errandOf(SITE)).toMatchObject({ job: JOB, presetId: 'dotnet' });
    await opening;
  });

  it('hands the job on as its page describes it, to the next page and to the list', async () => {
    const described = { ...JOB, title: 'Dev .NET Pleno' };
    await desk.begin(JOB, 'dotnet', HOME);

    await desk.describe(SITE, described);

    expect(await desk.errandOf(SITE)).toMatchObject({ job: described });
    await desk.end(SITE, { kind: 'sent' });
    expect(await desk.news(HOME, false)).toMatchObject({ job: described });
  });

  it('knows no errand of a page the user opened', async () => {
    expect(await desk.errandOf(SITE)).toBeUndefined();
    expect(await desk.beat(SITE, false)).toBe(true);
  });

  it('tells the page to stop when the user stops the list', async () => {
    await desk.begin(JOB, 'dotnet', HOME);
    expect(await desk.beat(SITE, false)).toBe(true);

    await desk.news(HOME, true);

    expect(await desk.beat(SITE, false)).toBe(false);
  });

  it('gives up on a page that went silent', async () => {
    await desk.begin(JOB, 'dotnet', HOME);
    time = 44_000;
    expect(await desk.news(HOME, false)).toBeUndefined();

    time = 46_000;

    expect(await desk.news(HOME, false)).toMatchObject({ outcome: skipped('siteDidNotAnswer') });
    expect(tabs.calls).toContain(`leave ${SITE} for ${HOME}`);
  });

  it('waits for a page that keeps giving signs of life', async () => {
    await desk.begin(JOB, 'dotnet', HOME);
    time = 40_000;
    await desk.beat(SITE, false);
    time = 80_000;

    expect(await desk.news(HOME, false)).toBeUndefined();
  });

  it('never takes a job for skipped once its send button was pressed', async () => {
    await desk.begin(JOB, 'dotnet', HOME);
    await desk.beat(SITE, true);
    await desk.beat(SITE, false);

    await desk.closed(SITE);

    expect(await desk.news(HOME, false)).toMatchObject({ outcome: { kind: 'unconfirmed' } });
  });

  it.each([
    [false, skipped('siteDidNotAnswer')],
    [true, { kind: 'stopped' }],
  ])('hears of a tab the user closed (stopping: %s)', async (stopping, expected) => {
    await desk.begin(JOB, 'dotnet', HOME);
    await desk.news(HOME, stopping);

    await desk.closed(SITE);

    expect(await desk.news(HOME, false)).toMatchObject({ outcome: expected });
  });

  it('keeps the end it was told when its tab closes after it', async () => {
    await desk.begin(JOB, 'dotnet', HOME);
    await desk.end(SITE, { kind: 'sent' });
    await desk.closed(SITE);

    expect(await desk.news(HOME, false)).toEqual({ job: JOB, outcome: { kind: 'sent' } });
  });

  it('follows an application the user started on the page of the job, and forgets it at its end', async () => {
    await desk.adopt(JOB, 'dotnet', SITE);
    expect(await desk.errandOf(SITE)).toMatchObject({ job: JOB });

    await desk.end(SITE, { kind: 'sent' });

    expect([await book.all(), tabs.calls]).toEqual([[], []]);
  });

  it('answers a list whose errand it lost', async () => {
    expect(await desk.news(HOME, false)).toEqual({ outcome: skipped('siteDidNotAnswer') });
  });
});
