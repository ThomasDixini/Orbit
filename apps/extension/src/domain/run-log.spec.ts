import { describe, expect, it } from 'vitest';
import { jobCard } from '../testing/fakes';
import { Outcome, skipped } from './outcome';
import { localDay, LogEntry, sentOn, withEntry } from './run-log';

const entry = (outcome: Outcome, on = '2026-12-28'): LogEntry => ({
  job: jobCard('1'),
  outcome,
  on,
});

describe('run log', () => {
  it('names the local day', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('counts the applications of the day, with the unconfirmed ones', () => {
    const log = [
      entry({ kind: 'sent' }),
      entry({ kind: 'unconfirmed' }),
      entry(skipped('declined')),
      entry({ kind: 'sent' }, '2026-12-27'),
    ];

    expect(sentOn(log, '2026-12-28')).toBe(2);
  });

  it('keeps one entry of a job for each day', () => {
    const before = [entry(skipped('newQuestions')), entry({ kind: 'sent' }, '2026-12-27')];

    const log = withEntry(before, entry({ kind: 'sent' }));

    expect(log).toEqual([entry({ kind: 'sent' }, '2026-12-27'), entry({ kind: 'sent' })]);
  });

  it('keeps the last 500 entries', () => {
    const full = Array.from({ length: 500 }, () => entry({ kind: 'sent' }, 'old'));

    const log = withEntry(full, entry({ kind: 'sent' }, 'new'));

    expect([log.length, log.at(-1)?.on]).toEqual([500, 'new']);
  });
});
