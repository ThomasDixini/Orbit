import { answerFor } from '../domain/answers';
import { JobCard, Outcome, skipped } from '../domain/outcome';
import { Preset, Profile } from '../domain/profile';
import { Question } from '../domain/question';
import { ApplicationForm, FormPage, RunControl, SendApproval } from './ports';

const MAX_PAGES = 25;

/** Fills and sends the application of one open job. */
export class ApplyToJob {
  constructor(
    private readonly form: ApplicationForm,
    private readonly approval: SendApproval,
    private readonly control: RunControl,
  ) {}

  /**
   * Goes through the form page by page. A required question without an answer, or an answer the site refuses,
   * leaves the job for later instead of sending a guess.
   * @example (await applyToJob.execute(job, preset, profile)).kind // 'sent'
   */
  async execute(job: JobCard, preset: Preset, profile: Profile): Promise<Outcome> {
    const opened = await this.form.open(job);
    const outcome = opened ? await this.walk(job, preset, profile) : skipped('formDidNotOpen');
    await this.form.close();
    return outcome;
  }

  private async walk(job: JobCard, preset: Preset, profile: Profile): Promise<Outcome> {
    let attached = false;
    for (let page = 0; page < MAX_PAGES; page += 1) {
      if (this.control.stopped) return { kind: 'stopped' };
      const { asksForResume, action } = this.form.read();
      if (asksForResume && !attached) attached = await this.form.attach(preset.resume);
      if (asksForResume && !attached) return skipped('answerRefused', [preset.resume.fileName]);
      const unknown = await this.answerPage(profile);
      if (unknown.length > 0) return skipped('newQuestions', unknown);
      const outcome = await this.leavePage(job, action);
      if (outcome !== undefined) return outcome;
    }
    return skipped('formDidNotEnd');
  }

  /** Sends the application or goes on to the next page, which settles nothing yet. */
  private async leavePage(job: JobCard, action: FormPage['action']): Promise<Outcome | undefined> {
    if (action === 'send') return this.send(job);
    if (action === 'none') return skipped('formDidNotEnd');
    const { moved, refused } = await this.form.advance();
    return moved ? undefined : skipped('answerRefused', refused);
  }

  /** Answers the page and says which required questions the profile does not settle. */
  private async answerPage(profile: Profile): Promise<readonly string[]> {
    const unknown: string[] = [];
    for (const question of this.form.read().questions) {
      const answer = answerFor(question, profile);
      if (answer === undefined && question.required) unknown.push(question.label);
      if (answer !== undefined && needsTyping(question, answer))
        await this.form.answer(question, answer);
    }
    return unknown;
  }

  private async send(job: JobCard): Promise<Outcome> {
    if (!(await this.approval.approves(job))) {
      return this.control.stopped ? { kind: 'stopped' } : skipped('declined');
    }
    return { kind: (await this.form.send()) ? 'sent' : 'unconfirmed' };
  }
}

function needsTyping(question: Question, answer: string): boolean {
  return question.current !== answer;
}
