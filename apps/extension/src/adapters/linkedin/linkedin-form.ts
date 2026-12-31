import { Advance, ApplicationForm, FormPage } from '../../application/ports';
import { JobCard, Outcome, SkipReason } from '../../domain/outcome';
import { Resume } from '../../domain/profile';
import { Question } from '../../domain/question';
import { plain } from '../../domain/text';
import { all, buttonNamed, sleep, textOf, waitFor, writeValue } from '../page/dom';
import { optionText, radiosNamed, readQuestions, readRefusals, RESUMES } from './form-reader';
import { offerFile } from '../page/file-handoff';

const APPLY_BUTTON =
  'button[aria-label*="candidatura simplificada" i],button[aria-label*="easy apply" i]';
const FORM = '[data-sdui-screen*="easyapply" i]';
const DISMISS =
  'button[data-dialog-dismiss],button[aria-label="Fechar"],button[aria-label="Dismiss"]';
const ADVANCE = /^(avançar|avaliar|continuar|next|review|continue)$/i;
const SEND = /^(enviar candidatura|submit application)$/i;
const UPLOAD = /^(carregar currículo|upload resume)$/i;
const DISCARD = /^(descartar|discard)$/i;
const SAVE = /^(salvar|save)$/i;
const CONFIRMATION = /candidatura (foi )?enviada|application (was )?(sent|submitted)/gi;

/** How long to wait for each answer of the site, in milliseconds. */
export interface FormWaits {
  readonly short: number;
  readonly long: number;
  readonly settle: number;
}

const DEFAULT_WAITS: FormWaits = { short: 3000, long: 15000, settle: 200 };

/** LinkedIn's "Candidatura simplificada" window. */
export class LinkedInForm implements ApplicationForm {
  /** The answer to "save this application?" when the form is closed. */
  private leaveBy = DISCARD;

  constructor(protected readonly waits: FormWaits = DEFAULT_WAITS) {}

  async open(job: JobCard): Promise<SkipReason | undefined> {
    const button = await waitFor(() => applyControl(job.id), this.waits.long);
    // An application the user had started is theirs: leaving it must not throw their answers away.
    this.leaveBy = button?.matches('a') ? SAVE : DISCARD;
    button?.click();
    const dialog =
      button &&
      (await waitFor(() => (this.hasForm() ? this.dialog() : undefined), this.waits.long));
    // The side panel may still show the job before: its form must never get this job's application.
    const title = plain(textOf(dialog?.querySelector('h2')));
    return title !== '' && title.includes(plain(job.company)) ? undefined : 'formDidNotOpen';
  }

  async read(): Promise<FormPage> {
    const dialog = this.requireDialog();
    return {
      questions: readQuestions(dialog),
      asksForResume:
        dialog.querySelector(RESUMES) !== null || buttonNamed(dialog, UPLOAD) !== undefined,
      action: this.action(dialog),
    };
  }

  async answer(question: Question, answer: string): Promise<void> {
    const dialog = this.requireDialog();
    const [place, key] = [question.id.slice(0, 5), question.id.slice(6)];
    if (place === 'group') {
      radiosNamed(dialog, key)
        .find((radio) => optionText(radio) === answer)
        ?.click();
    } else {
      this.fill(document.getElementById(key), answer);
    }
    await sleep(this.waits.settle);
  }

  async attach(resume: Resume): Promise<boolean> {
    const stored = this.storedResume(resume.fileName);
    if (stored === undefined) this.upload(resume);
    else if (!stored.checked) stored.click();
    const chosen = () => (this.storedResume(resume.fileName)?.checked ? true : undefined);
    return (await waitFor(chosen, this.waits.long)) === true;
  }

  async advance(): Promise<Advance> {
    const dialog = this.requireDialog();
    const [page, remarks] = [this.pageMark(), readRefusals(dialog).join()];
    buttonNamed(dialog, ADVANCE)?.click();
    await waitFor(
      () => this.pageMark() !== page || this.refusals().join() !== remarks || undefined,
      this.waits.short,
    );
    await sleep(this.waits.settle);
    const moved = this.pageMark() !== page;
    return { moved, refused: moved ? [] : this.refusals() };
  }

  async send(): Promise<Outcome> {
    const before = this.confirmations();
    buttonNamed(this.requireDialog(), SEND)?.click();
    const confirmed = () => this.confirmations() > before || undefined;
    const sent = (await waitFor(confirmed, this.waits.long)) === true;
    return { kind: sent ? 'sent' : 'unconfirmed' };
  }

  async close(): Promise<void> {
    for (let attempt = 0; attempt < 2 && this.dialog() !== undefined; attempt += 1) {
      const leave = () =>
        buttonNamed(this.dialog() ?? document.createDocumentFragment(), this.leaveBy);
      (leave() ?? this.dialog()?.querySelector<HTMLButtonElement>(DISMISS))?.click();
      await waitFor(() => this.dialog() === undefined || leave() || undefined, this.waits.short);
    }
    await waitFor(() => this.dialog() === undefined || undefined, this.waits.short);
  }

  private dialog(): HTMLDialogElement | undefined {
    return all<HTMLDialogElement>(document, 'dialog[open]').pop();
  }

  private requireDialog(): HTMLDialogElement {
    const dialog = this.dialog();
    if (dialog === undefined) throw new Error('Expected an open application form, found none');
    return dialog;
  }

  private hasForm(): boolean {
    const dialog = this.dialog();
    return (
      dialog !== undefined && dialog.querySelector(FORM) !== null && this.action(dialog) !== 'none'
    );
  }

  private action(dialog: Element): FormPage['action'] {
    if (buttonNamed(dialog, SEND) !== undefined) return 'send';
    return buttonNamed(dialog, ADVANCE) === undefined ? 'none' : 'advance';
  }

  private refusals(): string[] {
    const dialog = this.dialog();
    return dialog === undefined ? [] : readRefusals(dialog);
  }

  /** Tells one page of the form from the next: its "4 de 5 páginas", or its questions when it has none. */
  private pageMark(): string {
    const dialog = this.dialog();
    if (dialog === undefined) return '';
    const counter = textOf(dialog.querySelector('[componentkey="sduiA11y_screenStart"]'));
    return (
      counter ||
      readQuestions(dialog)
        .map((question) => question.label)
        .join() + this.action(dialog)
    );
  }

  private confirmations(): number {
    const places = [document.querySelector('main'), ...all(document, 'dialog,[role=alert]')];
    return places.map(textOf).join(' ').match(CONFIRMATION)?.length ?? 0;
  }

  private storedResume(fileName: string): HTMLInputElement | undefined {
    return all<HTMLInputElement>(this.requireDialog(), 'input[type=radio]').find(
      (radio) => radio.getAttribute('aria-label') === fileName,
    );
  }

  private upload(resume: Resume): void {
    offerFile({ ...resume, type: 'application/pdf' });
    buttonNamed(this.requireDialog(), UPLOAD)?.click();
  }

  private fill(field: HTMLElement | null, answer: string): void {
    if (field instanceof HTMLSelectElement) {
      const option = [...field.options].find((candidate) => textOf(candidate) === answer);
      if (option !== undefined) writeValue(field, option.value);
    } else if (field instanceof HTMLInputElement && field.type === 'checkbox') {
      if (!field.checked) field.click();
    } else if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
      writeValue(field, answer);
    }
  }
}

/** The button that opens the job's form, or the link LinkedIn puts in its place once an application was started. */
export function applyControl(jobId: string): HTMLElement | undefined {
  const started = `a[href*="/jobs/view/${jobId}/apply"]`;
  return document.querySelector<HTMLElement>(`${APPLY_BUTTON},${started}`) ?? undefined;
}
