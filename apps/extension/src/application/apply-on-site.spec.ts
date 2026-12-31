import { describe, expect, it } from 'vitest';
import { JobCard, skipped } from '../domain/outcome';
import { Preset } from '../domain/profile';
import {
  FakeApplier,
  FakeApproval,
  FakeControl,
  FakeForm,
  formPage,
  jobCard,
  PRESET,
  PROFILE,
} from '../testing/fakes';
import { ApplyAnywhere, ApplyOnSite } from './apply-on-site';
import { ApplyToJob } from './apply-to-job';
import { ErrandNews, Errands } from './ports';

const JOB: JobCard = { ...jobCard('1'), address: 'https://jobs.lever.co/acme/1' };

/** Pages that take a while to end their application. */
class FakeErrands implements Errands {
  readonly begun: string[] = [];
  readonly asked: boolean[] = [];

  constructor(private readonly end: ErrandNews = { outcome: { kind: 'sent' } }) {}

  async begin(job: JobCard, preset: Preset): Promise<void> {
    this.begun.push(`${job.id} ${preset.id}`);
  }

  async news(stopping: boolean): Promise<ErrandNews | undefined> {
    this.asked.push(stopping);
    return this.asked.length < 3 ? undefined : this.end;
  }
}

describe('ApplyOnSite', () => {
  it('hands the job over and waits for its end', async () => {
    const errands = new FakeErrands();

    expect(await new ApplyOnSite(errands, new FakeControl()).execute(JOB, PRESET)).toEqual({
      job: JOB,
      outcome: { kind: 'sent' },
    });
    expect(errands.begun).toEqual(['1 dotnet']);
  });

  it('answers the job as its own page describes it', async () => {
    const job = { ...JOB, title: 'Dev .NET Pleno' };
    const errands = new FakeErrands({ job, outcome: { kind: 'sent' } });

    const applied = await new ApplyOnSite(errands, new FakeControl()).execute(JOB, PRESET);

    expect(applied.job.title).toBe('Dev .NET Pleno');
  });

  it('tells the page when the user stopped the run', async () => {
    const [errands, control] = [new FakeErrands(), new FakeControl()];
    control.stopped = true;

    await new ApplyOnSite(errands, control).execute(JOB, PRESET);

    expect(errands.asked).toEqual([true, true, true]);
  });

  it('does not open a site it does not know, and names it', async () => {
    const errands = new FakeErrands();
    const job = { ...JOB, address: 'https://careers.acme.com/1' };

    const { outcome } = await new ApplyOnSite(errands, new FakeControl()).execute(job, PRESET);

    expect(outcome).toEqual(skipped('unsupportedSite', ['careers.acme.com']));
    expect(errands.begun).toEqual([]);
  });
});

function appliers() {
  const [form, onSite] = [new FakeForm([formPage({ action: 'send' })]), new FakeApplier()];
  const here = new ApplyToJob(form, new FakeApproval(), new FakeControl());
  return { form, onSite, anywhere: new ApplyAnywhere(here, onSite) };
}

describe('ApplyAnywhere', () => {
  it('sends each job to who can apply to it', async () => {
    const { anywhere, form, onSite } = appliers();

    await anywhere.execute(jobCard('2'), PRESET, PROFILE);
    await anywhere.execute(JOB, PRESET, PROFILE);

    expect([form.sends, onSite.jobs]).toEqual([1, ['1']]);
  });

  it.each([
    [{ ...JOB, obstacle: 'severalJobs' } as const, skipped('severalJobs')],
    [
      { ...JOB, address: 'mailto:rh@acme.com', obstacle: 'byEmail' } as const,
      skipped('byEmail', ['rh@acme.com']),
    ],
  ])('leaves alone what is not for it: %o', async (job, outcome) => {
    const { anywhere, form, onSite } = appliers();

    expect(await anywhere.execute(job, PRESET, PROFILE)).toEqual({ job, outcome });
    expect([form.sends, onSite.jobs]).toEqual([0, []]);
  });
});
