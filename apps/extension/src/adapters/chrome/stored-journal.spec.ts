import { beforeEach, describe, expect, it } from 'vitest';
import { SentApplication } from '../../application/record-applications';
import { Outcome, skipped } from '../../domain/outcome';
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

  it('keeps nothing of a job the user stopped in the middle', async () => {
    await record({ kind: 'stopped' });

    expect([await store.read('log'), announced]).toEqual([[], 0]);
  });
});

describe('ChromeStore', () => {
  it('keeps the applications waiting for Orbit', async () => {
    const waiting = [{ jobId: 'li-1' } as SentApplication];

    await store.replace(waiting);

    expect(await store.all()).toEqual(waiting);
  });
});
