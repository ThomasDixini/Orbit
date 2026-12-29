import { describe, expect, it } from 'vitest';
import {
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
import { ApplyToJob } from './apply-to-job';
import { ApplyToList } from './apply-to-list';

function run(form: FakeForm, journal = new FakeJournal(), control = new FakeControl()) {
  const jobs = new FakeJobList(['1', '2', '3', '4'].map(jobCard));
  const applyToJob = new ApplyToJob(form, new FakeApproval(), control);
  const list = new ApplyToList(jobs, applyToJob, journal, control);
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
    form.confirms = false;

    expect(await run(form)).toMatchObject({ sent: 0, stoppedBy: 'unconfirmed' });
    expect(form.sends).toBe(1);
  });

  it('stops when three forms in a row do not open', async () => {
    const form = sending();
    form.opens = false;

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

  it('stops when the user asks', async () => {
    const control = new FakeControl();
    control.stopped = true;

    expect(await run(sending(), new FakeJournal(), control)).toMatchObject({
      sent: 0,
      stoppedBy: 'stoppedByUser',
    });
  });
});
