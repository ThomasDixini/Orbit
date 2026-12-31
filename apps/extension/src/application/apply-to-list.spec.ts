import { describe, expect, it } from 'vitest';
import {
  FakeApplier,
  FakeApproval,
  FakeControl,
  FakeForm,
  FakeJobList,
  FakeJournal,
  formPage,
  jobCard,
  PRESET,
  PROFILE,
} from '../testing/fakes';
import { Outcome, skipped } from '../domain/outcome';
import { ApplyAnywhere } from './apply-on-site';
import { ApplyToJob } from './apply-to-job';
import { ApplyToList } from './apply-to-list';

function run(form: FakeForm, journal = new FakeJournal(), control = new FakeControl()) {
  const jobs = new FakeJobList(['1', '2', '3', '4'].map(jobCard));
  const applyToJob = new ApplyToJob(form, new FakeApproval(), control);
  const applier = new ApplyAnywhere(applyToJob, new FakeApplier());
  const list = new ApplyToList(jobs, applier, journal, control);
  return list.execute({ preset: PRESET, profile: PROFILE, dailyLimit: 10 });
}

const sending = () => new FakeForm([formPage({ action: 'send' })]);

describe('ApplyToList', () => {
  it('applies to every job, resting between one and the next', async () => {
    const control = new FakeControl();

    const summary = await run(sending(), new FakeJournal(), control);

    expect(summary).toEqual({ sent: 4, skipped: 0, stoppedBy: 'listEnded' });
    expect(control.pauses).toBe(3);
  });

  it('counts what went out earlier in the day', async () => {
    expect(await run(sending(), new FakeJournal(8))).toMatchObject({
      sent: 2,
      stoppedBy: 'dailyLimit',
    });
  });

  it('stops at a send the site did not confirm, so nothing goes out twice', async () => {
    const form = sending();
    form.endings = [{ kind: 'unconfirmed' }];

    expect(await run(form)).toMatchObject({ sent: 0, stoppedBy: 'unconfirmed' });
    expect(form.sends).toBe(1);
  });

  it('stops when three forms in a row do not open', async () => {
    const form = sending();
    form.obstacle = 'formDidNotOpen';

    expect(await run(form)).toMatchObject({ skipped: 3, stoppedBy: 'tooManyFailures' });
  });

  it('opens no other form when the user stops it during a rest', async () => {
    const control = new FakeControl();
    control.stopsAtPause = true;
    const form = sending();

    expect(await run(form, new FakeJournal(), control)).toMatchObject({
      sent: 1,
      stoppedBy: 'stoppedByUser',
    });
  });

  describe('on the sites of the companies', () => {
    async function runOutside(outcome: Outcome, address = 'https://jobs.lever.co/acme/1') {
      const control = new FakeControl();
      const jobs = new FakeJobList(['1', '2', '3', '4'].map((id) => ({ ...jobCard(id), address })));
      const list = new ApplyToList(jobs, new FakeApplier(outcome), new FakeJournal(), control);
      const summary = await list.execute({ preset: PRESET, profile: PROFILE, dailyLimit: 10 });
      return { summary, pauses: control.pauses };
    }

    it.each([[{ kind: 'unconfirmed' } as const], [skipped('formDidNotOpen')]])(
      'goes on to the next job after %o',
      async (outcome) => {
        expect((await runOutside(outcome)).summary.stoppedBy).toBe('listEnded');
      },
    );

    it.each(['unsupportedSite', 'severalJobs', 'byEmail', 'elsewhere'] as const)(
      'does not rest after %s, which it does not even open',
      async (reason) => {
        expect((await runOutside(skipped(reason))).pauses).toBe(0);
      },
    );

    it.each([
      [{ kind: 'unconfirmed' } as const, 'unconfirmed'],
      [skipped('formDidNotOpen'), 'tooManyFailures'],
    ])('stops after %o on the LinkedIn page of a job, as in the search', async (outcome, stop) => {
      const onLinkedIn = 'https://www.linkedin.com/jobs/view/1/';

      expect((await runOutside(outcome, onLinkedIn)).summary.stoppedBy).toBe(stop);
    });
  });

  it('stops when the user asks', async () => {
    const control = new FakeControl();
    control.stopped = true;

    expect(await run(sending(), new FakeJournal(), control)).toMatchObject({
      sent: 0,
      stoppedBy: 'stoppedByUser',
    });
  });
});
