import {
  Advance,
  Application,
  ApplicationForm,
  FormPage,
  JobApplier,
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
import { JobCard, Outcome, SkipReason } from '../domain/outcome';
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
  contact: {
    name: 'Ana Souza Lima',
    email: 'ana@example.com',
    phone: '(11) 99999-0000',
    cpf: '000.000.000-00',
    cep: '01000-000',
    state: 'SP',
    linkedIn: 'https://www.linkedin.com/in/ana-example',
    gitHub: 'https://github.com/ana-example',
    portfolio: '',
  },
  acceptsPrivacyTerms: true,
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
  obstacle: SkipReason | undefined;
  /** How each send ends, in order; the last one stays. */
  endings: (Outcome | undefined)[] = [{ kind: 'sent' }];
  attaches = true;
  refuses: readonly string[] = [];
  /** The questions that show up on the page after the first answer. */
  adds: Question[] = [];
  sends = 0;
  closes = 0;
  private readonly shownToo: Question[] = [];
  private page = 0;

  constructor(private readonly pages: readonly FormPage[]) {}

  async open(): Promise<SkipReason | undefined> {
    this.page = 0;
    return this.obstacle;
  }

  async read(): Promise<FormPage> {
    const page = this.pages[Math.min(this.page, this.pages.length - 1)];
    return { ...page, questions: [...page.questions, ...this.shownToo] };
  }

  async answer(asked: Question, answer: string): Promise<void> {
    this.answered.push(`${asked.label} ${answer}`);
    this.shownToo.push(...this.adds.splice(0));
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

  async send(): Promise<Outcome | undefined> {
    this.sends += 1;
    this.page += 1;
    return this.endings.length > 1 ? this.endings.shift() : this.endings[0];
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

/** A job applier that ends every application the same way. */
export class FakeApplier implements JobApplier {
  readonly jobs: string[] = [];

  constructor(private readonly outcome: Outcome = { kind: 'sent' }) {}

  async execute(job: JobCard): Promise<Application> {
    this.jobs.push(job.id);
    return { job, outcome: this.outcome };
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
