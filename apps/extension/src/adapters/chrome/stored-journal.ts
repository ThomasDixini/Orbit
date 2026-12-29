import { RunJournal } from '../../application/ports';
import { SentApplication } from '../../application/record-applications';
import { JobCard, Outcome } from '../../domain/outcome';
import { Preset } from '../../domain/profile';
import { localDay, LogEntry, sentOn, withEntry } from '../../domain/run-log';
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
    if (outcome.kind === 'skipped' && outcome.reason === 'newQuestions') {
      await this.collect(outcome.details);
    }
    if (outcome.kind === 'sent') await this.handOn(sentApplication(entry, preset));
    this.announce(entry);
  }

  private async collect(questions: readonly string[]): Promise<void> {
    const known = await this.store.read('newQuestions');
    await this.store.write('newQuestions', [...new Set([...known, ...questions])]);
  }
}

function sentApplication({ job, on }: LogEntry, preset: Preset): SentApplication {
  const { title, company, place } = job;
  return { jobId: `li-${job.id}`, title, company, place, resumeName: preset.resume.fileName, on };
}
