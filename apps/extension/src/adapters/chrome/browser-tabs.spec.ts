import { beforeEach, describe, expect, it } from 'vitest';
import { FakeChrome } from '../../testing/fake-chrome';
import { jobCard, PRESET } from '../../testing/fakes';
import { BackgroundErrands } from './background-errands';
import { BrowserTabs, SessionErrandBook } from './browser-tabs';

const JOB = { ...jobCard('1'), address: 'https://jobs.lever.co/acme/1' };
let browser: FakeChrome;

beforeEach(() => {
  browser = FakeChrome.install();
});

describe('BrowserTabs', () => {
  it('opens the form of the job and goes back to the list', async () => {
    const tabs = new BrowserTabs();

    expect(await tabs.open(JOB)).toBe(7);
    await tabs.leave(7, 1);

    expect(browser.tabCalls).toEqual([
      'open https://jobs.lever.co/acme/1/apply',
      'show 1',
      'close 7',
    ]);
  });

  it('does not mind a tab the user closed', async () => {
    browser.closedTabs = [1];

    await new BrowserTabs().leave(7, 1);

    expect(browser.tabCalls).toEqual(['close 7']);
  });

  it('refuses a job without an address, naming it', async () => {
    await expect(new BrowserTabs().open(jobCard('1'))).rejects.toThrow('address of job 1');
  });
});

describe('SessionErrandBook', () => {
  it('keeps the errands', async () => {
    const book = new SessionErrandBook();
    expect(await book.all()).toEqual([]);

    await book.replace([
      { job: JOB, presetId: 'a', tab: 7, heardAt: 0, sending: false, stopping: false },
    ]);

    expect(await book.all()).toMatchObject([{ tab: 7 }]);
  });
});

describe('BackgroundErrands', () => {
  it('asks the background, and reads its null as no news', async () => {
    const answers: unknown[] = [undefined, null, { outcome: { kind: 'sent' } }];
    const asked: unknown[] = [];
    const errands = new BackgroundErrands(async (message) => {
      asked.push(message);
      return answers.shift();
    }, 1);

    await errands.begin(JOB, PRESET);

    expect(await errands.news(false)).toBeUndefined();
    expect(await errands.news(true)).toEqual({ outcome: { kind: 'sent' } });
    expect(asked).toEqual([
      { kind: 'beginErrand', job: JOB, presetId: 'dotnet' },
      { kind: 'errandNews', stopping: false },
      { kind: 'errandNews', stopping: true },
    ]);
  });
});
