import { describe, expect, it } from 'vitest';
import { jobCard } from '../testing/fakes';
import { Session } from './session';

describe('Session', () => {
  it('lets every application go out when the user did not ask to review', async () => {
    expect(await new Session().approves(jobCard('1'))).toBe(true);
  });

  it('asks the user when they want to review', async () => {
    expect(await new Session(async () => false).approves(jobCard('1'))).toBe(false);
  });

  it('cuts the rest short when the user stops the run', async () => {
    const session = new Session(undefined, { least: 60_000, extra: 0 });
    session.stopped = true;

    await expect(session.pauseBetweenJobs()).resolves.toBeUndefined();
  });
});
