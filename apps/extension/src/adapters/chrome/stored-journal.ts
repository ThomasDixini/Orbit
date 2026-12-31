import { RunJournal } from '../../application/ports';
import { SentApplication } from '../../application/record-applications';
import { isLeftToTheUser, isSettledBy, JobCard, Outcome } from '../../domain/outcome';
import { Preset } from '../../domain/profile';
import { localDay, LogEntry, sentOn, withEntry } from '../../domain/run-log';
import { withJobByHand, withoutJob, withSettled } from '../../domain/settled';
import { ChromeStore } from './chrome-store';

/** Keeps each outcome in the browser, collects the new questions and hands what was sent on to Orbit. */
export class StoredJournal implements RunJournal {
  constructor(
    private readonly store: ChromeStore,
    private readonly handOn: (application: SentApplication) => Promise<unknown>,
    private readonly announce: (entry: LogEntry) => void,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async sentToday(): Promise<number> {
    return sentOn(await this.store.read('log'), localDay(this.now()));
  }

  async record(job: JobCard, preset: Preset, outcome: Outcome): Promise<void> {
    if (outcome.kind === 'stopped') return;
    const entry: LogEntry = { job, outcome, on: localDay(this.now()) };
    await this.store.write('log', withEntry(await this.store.read('log'), entry));
    await this.sortOut(entry);
    if (outcome.kind === 'skipped' && outcome.reason === 'newQuestions') {
      await this.collect(outcome.details);
    }
    if (outcome.kind === 'sent') await this.handOn(sentApplication(entry, preset));
    this.announce(entry);
  }

  /** Keeps a settled job from coming back, and puts one that needs the user on their list. */
  private async sortOut(entry: LogEntry): Promise<void> {
    const { job, outcome } = entry;
    if (isSettledBy(outcome)) {
      await this.store.write('settled', withSettled(await this.store.read('settled'), job));
    }
    const byHand = await this.store.read('byHand');
    await this.store.write(
      'byHand',
      isLeftToTheUser(job, outcome) ? withJobByHand(byHand, entry) : withoutJob(byHand, job.id),
    );
  }

  private async collect(questions: readonly string[]): Promise<void> {
    const known = await this.store.read('newQuestions');
    await this.store.write('newQuestions', [...new Set([...known, ...questions])]);
  }
}

function sentApplication({ job, on }: LogEntry, preset: Preset): SentApplication {
  const { title, company, place, address } = job;
  // LinkedIn numbers its jobs; one found on the site of its company brings the id Orbit knows it by.
  const jobId = /^\d+$/.test(job.id) ? `li-${job.id}` : job.id;
  return { jobId, title, company, place, resumeName: preset.resume.fileName, address, on };
}
