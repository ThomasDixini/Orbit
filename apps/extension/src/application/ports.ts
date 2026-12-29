import { JobCard, Outcome } from '../domain/outcome';
import { Preset, Resume } from '../domain/profile';
import { Question } from '../domain/question';

/** The jobs the user filtered, one at a time. */
export interface JobList {
  /** Opens the next job not applied to yet; undefined when the list ended. */
  next(): Promise<JobCard | undefined>;
}

/** What one page of the form shows. */
export interface FormPage {
  readonly questions: readonly Question[];
  readonly asksForResume: boolean;
  /** What its main button does; `none` when there is no button to go on. */
  readonly action: 'advance' | 'send' | 'none';
}

/** Whether the form went on, and what the site wrote beside the answers it refused. */
export interface Advance {
  readonly moved: boolean;
  readonly refused: readonly string[];
}

/** The application form of the open job. */
export interface ApplicationForm {
  /** Opens the form of this job; false when it did not open or belongs to another job. */
  open(job: JobCard): Promise<boolean>;
  read(): FormPage;
  answer(question: Question, answer: string): Promise<void>;
  attach(resume: Resume): Promise<boolean>;
  /** Goes to the next page. */
  advance(): Promise<Advance>;
  /** Sends the application; answers whether the site confirmed it. */
  send(): Promise<boolean>;
  /** Closes what is open, without saving a draft. */
  close(): Promise<void>;
}

/** The user's say before an application goes out, when they asked to review each one. */
export interface SendApproval {
  approves(job: JobCard): Promise<boolean>;
}

/** Keeps what happened to each job. */
export interface RunJournal {
  sentToday(): Promise<number>;
  record(job: JobCard, preset: Preset, outcome: Outcome): Promise<void>;
}

/** The waits of a run and the user's stop button. */
export interface RunControl {
  readonly stopped: boolean;
  pauseBetweenJobs(): Promise<void>;
}
