import { answerFor } from '../domain/answers';
import { JobCard, Outcome, skipped } from '../domain/outcome';
import { Preset, Profile } from '../domain/profile';
import { Question } from '../domain/question';
import { ApplicationForm, FormApplier, FormPage, RunControl, SendApproval } from './ports';

const MAX_PAGES = 25;
// An answer can bring up other questions (the country, then its cities), so a page is read again after it is filled.
const MAX_PASSES = 5;

/** Fills and sends the application of one open job. */
export class ApplyToJob implements FormApplier {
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
    const obstacle = await this.form.open(job);
    const outcome =
      obstacle === undefined ? await this.walk(job, preset, profile) : skipped(obstacle);
    await this.form.close();
    return outcome;
  }

  private async walk(job: JobCard, preset: Preset, profile: Profile): Promise<Outcome> {
    let [attached, sent] = [false, false];
    for (let page = 0; page < MAX_PAGES; page += 1) {
      if (this.control.stopped) return ended(sent, { kind: 'stopped' });
      const { asksForResume, action } = await this.form.read();
      if (asksForResume && !attached) attached = await this.form.attach(preset.resume);
      if (asksForResume && !attached) return skipped('answerRefused', [preset.resume.fileName]);
      const unknown = await this.answerPage(profile);
      if (unknown.length > 0) return ended(sent, skipped('newQuestions', unknown));
      const outcome = await this.leavePage(job, action);
      if (outcome !== undefined) return ended(sent, outcome);
      sent ||= action === 'send';
    }
    return ended(sent, skipped('formDidNotEnd'));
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
    const given = new Map<string, string>();
    let unknown: readonly string[] = [];
    for (let pass = 0; pass < MAX_PASSES; pass += 1) {
      const { questions } = await this.form.read();
      unknown = questions.filter((asked) => isUnknown(asked, profile)).map(({ label }) => label);
      if (!(await this.fill(questions, profile, given))) break;
    }
    return unknown;
  }

  /** Gives the answers not given yet, and says whether there was one. */
  private async fill(
    questions: readonly Question[],
    profile: Profile,
    given: Map<string, string>,
  ): Promise<boolean> {
    const before = given.size;
    for (const question of questions) {
      const answer = answerFor(question, profile);
      if (answer === undefined || answer === question.current || given.has(question.id)) continue;
      given.set(question.id, answer);
      await this.form.answer(question, answer);
    }
    return given.size > before;
  }

  private async send(job: JobCard): Promise<Outcome | undefined> {
    if (await this.approval.approves(job)) return this.form.send();
    return this.control.stopped ? { kind: 'stopped' } : skipped('declined');
  }
}

function isUnknown(question: Question, profile: Profile): boolean {
  return question.required && answerFor(question, profile) === undefined;
}

/** Once the site took the application, whatever stops the questions it adds is for the user to check. */
function ended(sentBefore: boolean, outcome: Outcome): Outcome {
  return sentBefore && outcome.kind !== 'sent' ? { kind: 'unconfirmed' } : outcome;
}
