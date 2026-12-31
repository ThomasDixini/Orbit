import { beforeEach, describe, expect, it } from 'vitest';
import { SentApplication } from '../../application/record-applications';
import { Outcome, skipped } from '../../domain/outcome';
import { EMPTY_PROFILE } from '../../domain/profile';
import { FakeChrome } from '../../testing/fake-chrome';
import { jobCard, PRESET } from '../../testing/fakes';
import { ChromeStore } from './chrome-store';
import { StoredJournal } from './stored-journal';

let store: ChromeStore;
let handedOn: SentApplication[];
let announced: number;
let journal: StoredJournal;
const record = (outcome: Outcome) => journal.record(jobCard('7'), PRESET, outcome);

beforeEach(() => {
  FakeChrome.install();
  store = new ChromeStore();
  handedOn = [];
  announced = 0;
  journal = new StoredJournal(
    store,
    async (application) => handedOn.push(application),
    () => (announced += 1),
    () => new Date(2026, 11, 28, 22),
  );
});

describe('StoredJournal', () => {
  it('hands what was sent on to Orbit and counts it for the day', async () => {
    await record({ kind: 'sent' });

    expect(await journal.sentToday()).toBe(1);
    expect(handedOn).toEqual([
      {
        jobId: 'li-7',
        title: 'Dev .NET',
        company: 'Acme',
        place: 'Brasil (Remoto)',
        resumeName: 'cv.pdf',
        on: '2026-12-28',
      },
    ]);
  });

  it('collects each new question once', async () => {
    await record(skipped('newQuestions', ['Usa Kafka?']));
    await record(skipped('newQuestions', ['Usa Kafka?', 'Usa Go?']));

    expect(await store.read('newQuestions')).toEqual(['Usa Kafka?', 'Usa Go?']);
    expect([handedOn.length, announced]).toEqual([0, 2]);
  });

  describe('of a job on the site of its company', () => {
    const address = 'https://jobs.lever.co/acme/1';
    const outside = { ...jobCard('7'), address };
    const byHand = async () => (await store.read('byHand')).map(({ job }) => job.id);

    it('leaves to the user what the extension could not do, until it is applied to', async () => {
      await journal.record(outside, PRESET, skipped('signIn'));
      expect(await byHand()).toEqual(['7']);

      await journal.record(outside, PRESET, { kind: 'sent' });
      expect(await byHand()).toEqual([]);
      expect(handedOn).toMatchObject([{ jobId: 'li-7', address }]);
    });

    it('settles it, so that no run applies to it again', async () => {
      await journal.record(outside, PRESET, { kind: 'unconfirmed' });

      expect(await store.read('settled')).toEqual(['7', 'jobs.lever.co/acme/1']);
      expect(await byHand()).toEqual(['7']);
    });

    it('counts it once, though its page and the list both tell of it', async () => {
      await journal.record(outside, PRESET, { kind: 'sent' });
      await journal.record(outside, PRESET, { kind: 'sent' });

      expect(await journal.sentToday()).toBe(1);
    });

    it('keeps the id of a job found on that site itself', async () => {
      await journal.record({ ...outside, id: 'gupy-9' }, PRESET, { kind: 'sent' });

      expect(handedOn).toMatchObject([{ jobId: 'gupy-9' }]);
    });
  });

  it('keeps nothing of a job the user stopped in the middle', async () => {
    await record({ kind: 'stopped' });

    expect([await store.read('log'), announced]).toEqual([[], 0]);
  });
});

describe('ChromeStore', () => {
  it('completes settings saved before an option existed', async () => {
    await chrome.storage.local.set({ settings: { dailyLimit: 5, profile: { city: 'Lima' } } });

    const settings = await store.settings();

    expect([settings.dailyLimit, settings.companySites]).toEqual([5, true]);
    expect(settings.profile).toEqual({ ...EMPTY_PROFILE, city: 'Lima' });
  });

  it('keeps the applications waiting for Orbit', async () => {
    const waiting = [{ jobId: 'li-1' } as SentApplication];

    await store.replace(waiting);

    expect(await store.all()).toEqual(waiting);
  });
});
