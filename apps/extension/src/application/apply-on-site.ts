import { JobCard, Outcome, SkipReason, skipped } from '../domain/outcome';
import { Preset, Profile } from '../domain/profile';
import { canApplyAt, hostOf } from '../domain/sites';
import { Application, Errands, FormApplier, JobApplier, RunControl } from './ports';

/** Applies to a job on a page of its own: the one of its company or, for a job of a post, LinkedIn's. */
export class ApplyOnSite implements JobApplier {
  constructor(
    private readonly errands: Errands,
    private readonly control: RunControl,
  ) {}

  /**
   * Hands the application over and waits for its end; a site whose form is not known is not even opened.
   * @example (await applyOnSite.execute({ ...job, address }, preset)).outcome.kind // 'sent'
   */
  async execute(job: JobCard, preset: Preset): Promise<Application> {
    const address = job.address ?? '';
    if (!canApplyAt(address))
      return { job, outcome: skipped('unsupportedSite', [hostOf(address)]) };
    await this.errands.begin(job, preset);
    for (;;) {
      const news = await this.errands.news(this.control.stopped);
      if (news !== undefined) return { job, ...news };
    }
  }
}

/** Sends each job to who can apply to it: the form beside the list, or a page of its own. */
export class ApplyAnywhere implements JobApplier {
  constructor(
    private readonly here: FormApplier,
    private readonly elsewhere: JobApplier,
  ) {}

  /** @example await applyAnywhere.execute(job, preset, profile) */
  async execute(job: JobCard, preset: Preset, profile: Profile): Promise<Application> {
    if (job.obstacle !== undefined) return { job, outcome: leftAlone(job, job.obstacle) };
    if (job.address !== undefined) return this.elsewhere.execute(job, preset, profile);
    return { job, outcome: await this.here.execute(job, preset, profile) };
  }
}

function leftAlone({ address = '' }: JobCard, reason: SkipReason): Outcome {
  return skipped(reason, reason === 'byEmail' ? [address.replace('mailto:', '')] : []);
}
