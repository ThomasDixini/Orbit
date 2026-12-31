import { describe, expect, it } from 'vitest';
import { jobCard } from '../testing/fakes';
import { isSettledBy, isLeftToTheUser, skipped } from './outcome';
import { isSettled, withJobByHand, withoutJob, withSettled } from './settled';

const address = 'https://jobs.lever.co/acme/1';
const outside = (id: string) => ({ ...jobCard(id), address });

describe('the settled jobs', () => {
  it('know a job again by its address in another announcement', () => {
    const settled = withSettled([], outside('1'));

    expect(isSettled(settled, { ...outside('2'), address: `${address}/apply?source=x` })).toBe(
      true,
    );
    expect(isSettled(settled, jobCard('2'))).toBe(false);
  });

  it('do not take every job of a recruiter for the one they wrote about', () => {
    const byEmail = (id: string) => ({ ...jobCard(id), address: 'mailto:rh@acme.com' });
    const settled = withSettled([], byEmail('post-1'));

    expect([isSettled(settled, byEmail('post-1')), isSettled(settled, byEmail('post-2'))]).toEqual([
      true,
      false,
    ]);
  });

  it.each([
    [{ kind: 'sent' } as const, true],
    [{ kind: 'unconfirmed' } as const, true],
    [{ kind: 'stopped' } as const, false],
    [skipped('alreadyApplied'), true],
    [skipped('newQuestions'), false],
  ])('count %o as settled: %s', (outcome, expected) => {
    expect(isSettledBy(outcome)).toBe(expected);
  });
});

describe('the jobs left to the user', () => {
  it.each([
    [skipped('unsupportedSite'), true],
    [skipped('byEmail'), true],
    [skipped('elsewhere'), false],
    [{ kind: 'unconfirmed' } as const, true],
    [skipped('newQuestions'), false],
    [{ kind: 'sent' } as const, false],
  ])('hold a job outside LinkedIn after %o: %s', (outcome, expected) => {
    expect(isLeftToTheUser(outside('1'), outcome)).toBe(expected);
    expect(isLeftToTheUser(jobCard('1'), outcome)).toBe(false);
  });

  it('list each job once', () => {
    const entry = (id: string) => ({ job: outside(id), outcome: skipped('signIn'), on: '' });
    const jobs = withJobByHand(withJobByHand([entry('2')], entry('1')), entry('1'));

    expect(jobs.map(({ job }) => job.id)).toEqual(['2', '1']);
    expect(withoutJob(jobs, '2')).toHaveLength(1);
  });
});
