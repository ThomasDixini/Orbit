import { JobCard, Outcome, SkipReason } from '../domain/outcome';
import { Preset, Profile, Resume } from '../domain/profile';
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
  /** Opens the form of this job; answers why it is not there, or undefined when it is. */
  open(job: JobCard): Promise<SkipReason | undefined>;
  read(): Promise<FormPage>;
  answer(question: Question, answer: string): Promise<void>;
  attach(resume: Resume): Promise<boolean>;
  /** Goes to the next page. */
  advance(): Promise<Advance>;
  /** Sends the application; undefined when the site answers with more questions instead of an end. */
  send(): Promise<Outcome | undefined>;
  /** Closes what is open, without saving a draft. */
  close(): Promise<void>;
}

/** Applies to the job whose page is open. */
export interface FormApplier {
  execute(job: JobCard, preset: Preset, profile: Profile): Promise<Outcome>;
}

/** An application that ended, with the job as its own page describes it. */
export interface Application {
  readonly job: JobCard;
  readonly outcome: Outcome;
}

/** Applies to one job, wherever its form is. */
export interface JobApplier {
  execute(job: JobCard, preset: Preset, profile: Profile): Promise<Application>;
}

/** The applications done on another page, which the background opens and closes. */
export interface Errands {
  /** Opens the job's own page and hands the application over to it. */
  begin(job: JobCard, preset: Preset): Promise<void>;
  /** How it ended, or undefined while it goes on. With `stopping`, the page is told to give up. */
  news(stopping: boolean): Promise<ErrandNews | undefined>;
}

/** How an application on another page ended. The job is missing when that page was lost. */
export type ErrandNews = Pick<Application, 'outcome'> & Partial<Pick<Application, 'job'>>;

/** Finds out where a shortened link leads. */
export interface LinkTracer {
  /** The address behind a short link; any other address, or one that does not answer, comes back as it is. */
  follow(address: string): Promise<string>;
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
