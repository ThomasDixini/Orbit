import {
  Advance,
  ApplicationForm,
  FormPage,
  JobList,
  RunControl,
  RunJournal,
  SendApproval,
} from '../application/ports';
import {
  OrbitJobs,
  PendingApplications,
  SentApplication,
} from '../application/record-applications';
import { JobCard, Outcome } from '../domain/outcome';
import { Preset, Profile, Resume } from '../domain/profile';
import { Question } from '../domain/question';

export const PRESET: Preset = {
  id: 'dotnet',
  name: '.NET',
  resume: { fileName: 'cv.pdf', base64: '' },
};

export const PROFILE: Profile = {
  city: 'Lima',
  salary: { clt: 5000, pj: 7000, unknownContract: 6000 },
  yearsOfExperience: { 'C#': 4, '.NET': 3, 'ASP.NET Core': 2, React: 1 },
  answers: [{ question: 'Aceita viajar?', answer: 'Sim, sem problema' }],
};

export function question(changes: Partial<Question> = {}): Question {
  const base = { id: 'q1', label: 'Aceita viajar?', kind: 'text', required: true } as const;
  return { ...base, options: [], current: '', ...changes };
}

export function jobCard(id: string): JobCard {
  return { id, title: 'Dev .NET', company: 'Acme', place: 'Brasil (Remoto)' };
}

export function formPage(changes: Partial<FormPage> = {}): FormPage {
  return { questions: [], asksForResume: false, action: 'advance', ...changes };
}

export class FakeForm implements ApplicationForm {
  readonly answered: string[] = [];
  readonly attached: string[] = [];
  opens = true;
  confirms = true;
  attaches = true;
  refuses: readonly string[] = [];
  sends = 0;
  closes = 0;
  private page = 0;

  constructor(private readonly pages: readonly FormPage[]) {}

  async open(): Promise<boolean> {
    this.page = 0;
    return this.opens;
  }

  read(): FormPage {
    return this.pages[Math.min(this.page, this.pages.length - 1)];
  }

  async answer(asked: Question, answer: string): Promise<void> {
    this.answered.push(`${asked.label} ${answer}`);
  }

  async attach(resume: Resume): Promise<boolean> {
    this.attached.push(resume.fileName);
    return this.attaches;
  }

  async advance(): Promise<Advance> {
    const moved = this.refuses.length === 0;
    if (moved) this.page += 1;
    return { moved, refused: this.refuses };
  }

  async send(): Promise<boolean> {
    this.sends += 1;
    return this.confirms;
  }

  async close(): Promise<void> {
    this.closes += 1;
  }
}

export class FakeApproval implements SendApproval {
  constructor(private readonly answer = true) {}

  async approves(): Promise<boolean> {
    return this.answer;
  }
}

export class FakeControl implements RunControl {
  stopped = false;
  stopsAtPause = false;
  pauses = 0;

  async pauseBetweenJobs(): Promise<void> {
    this.pauses += 1;
    this.stopped ||= this.stopsAtPause;
  }
}

export class FakeJobList implements JobList {
  constructor(private readonly waiting: JobCard[]) {}

  async next(): Promise<JobCard | undefined> {
    return this.waiting.shift();
  }
}

export class FakeJournal implements RunJournal {
  readonly outcomes: Outcome[] = [];

  constructor(private readonly before = 0) {}

  async sentToday(): Promise<number> {
    return this.before + this.outcomes.filter((outcome) => outcome.kind === 'sent').length;
  }

  async record(_job: JobCard, _preset: Preset, outcome: Outcome): Promise<void> {
    this.outcomes.push(outcome);
  }
}

export class FakeOrbit implements OrbitJobs {
  readonly calls: string[] = [];
  online = true;

  constructor(private readonly statuses: Record<string, string> = {}) {}

  async statusOf(jobId: string): Promise<string | undefined> {
    if (!this.online) throw new Error('Orbit is closed');
    return this.statuses[jobId];
  }

  async create(application: SentApplication): Promise<void> {
    this.calls.push(`create ${application.jobId}`);
  }

  async markApplied(jobId: string, on: string): Promise<void> {
    this.calls.push(`applied ${jobId} ${on}`);
  }
}

export class FakePending implements PendingApplications {
  constructor(private waiting: readonly SentApplication[] = []) {}

  async all(): Promise<readonly SentApplication[]> {
    return this.waiting;
  }

  async replace(pending: readonly SentApplication[]): Promise<void> {
    this.waiting = pending;
  }
}
