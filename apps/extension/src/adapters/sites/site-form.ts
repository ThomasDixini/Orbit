import { Advance, ApplicationForm, FormPage } from '../../application/ports';
import { SEVERAL } from '../../domain/answers';
import { Outcome, SkipReason, skipped } from '../../domain/outcome';
import { PageFile } from '../../domain/page-file';
import { Resume } from '../../domain/profile';
import { Question } from '../../domain/question';
import { all, isShown, sleep, textOf, ValueField, waitFor, writeValue } from '../page/dom';
import { pickFile } from '../page/file-handoff';
import { DrawnList, ListWaits } from './drawn-list';
import { FieldGroup, optionLabel, readGroups } from './field-reader';
import {
  asksForPerson,
  confirmations,
  failure,
  refusesResume,
  saysApplied,
  saysClosed,
  saysUnfinished,
} from './page-words';
import { SiteRecipe } from './recipes';

const BUTTONS = 'button,input[type=submit],a[role=button]';
const ADVANCE =
  /^(avançar|próxim[ao]|continuar|continuar candidatura|salvar e continuar|next|continue)$/i;
const SEND =
  /^(enviar( (minha )?(inscrição|candidatura))?|continuar inscrição|candidatar-se para a vaga|finalizar candidatura|submit( (my )?application)?)$/i;
const ERROR_LEVELS = 4;

/** What the page of the job has to tell while its form is filled. */
export interface SiteWatch {
  readonly stopped: boolean;
  /** Called right before the click that sends the application. */
  sending(): Promise<void>;
  /** The site asks the user to prove they are a person. */
  needsPerson(): void;
}

/** How long to wait for each answer of the site, in milliseconds. */
export interface SiteWaits extends ListWaits {
  readonly load: number;
  readonly upload: number;
  readonly page: number;
  readonly send: number;
  /** For the user to do what only a person can. */
  readonly person: number;
  readonly settle: number;
}

const DEFAULT_WAITS: SiteWaits = {
  open: 1500,
  search: 6000,
  load: 25_000,
  upload: 30_000,
  page: 5000,
  send: 60_000,
  person: 180_000,
  settle: 250,
};

/** The application form of a company, on one of the sites whose form is known. */
export class SiteForm implements ApplicationForm {
  private groups: readonly FieldGroup[] = [];
  private readonly listed = new Map<string, readonly string[]>();

  constructor(
    private readonly recipe: SiteRecipe,
    private readonly watch: SiteWatch,
    private readonly waits: SiteWaits = DEFAULT_WAITS,
    private readonly pick: (field: HTMLInputElement, file: PageFile) => void = pickFile,
  ) {}

  async open(): Promise<SkipReason | undefined> {
    const first = await waitFor(() => this.arrival(), this.waits.load);
    if (typeof first !== 'object') return obstacleOf(first);
    follow(first);
    const next = () => {
      const arrived = this.arrival();
      return typeof arrived === 'object' ? undefined : arrived;
    };
    return obstacleOf(await waitFor(next, this.waits.load));
  }

  /**
   * Whether the open page is that of a job one can apply to.
   * @example panel.show(form.isHere())
   */
  isHere(): boolean {
    return this.hasForm() || this.begin() !== undefined;
  }

  async read(): Promise<FormPage> {
    this.groups = readGroups(this.requireForm(), this.recipe);
    const questions: Question[] = [];
    for (const group of this.groups) questions.push(await this.withOptions(group));
    return { questions, asksForResume: this.resumeField() !== undefined, action: this.action() };
  }

  async answer(question: Question, answer: string): Promise<void> {
    const group = this.groups.find((known) => known.question.id === question.id);
    if (group === undefined) return;
    if (group.drawn) await this.pickFrom(group, question, answer);
    else fill(group.parts, question, answer);
    await sleep(this.waits.settle);
  }

  async attach(resume: Resume): Promise<boolean> {
    const field = this.resumeField();
    if (field === undefined) return false;
    this.pick(field, { ...resume, type: 'application/pdf' });
    const shown = await waitFor(() => this.resumeEnd(resume.fileName), this.waits.upload);
    // A site may shorten the name it shows; what it did not refuse is still in its field.
    return shown ?? this.resumeField()?.files?.[0]?.name === resume.fileName;
  }

  async advance(): Promise<Advance> {
    const [step, errors] = [this.step(), this.errors()];
    const button = await waitFor(() => this.enabled(ADVANCE), this.waits.page);
    button?.click();
    const news = () => this.isPast(step) || this.newErrors(errors).length > 0 || undefined;
    if (button !== undefined) await waitFor(news, this.waits.page);
    await sleep(this.waits.settle);
    const moved = this.isPast(step);
    return { moved, refused: moved ? [] : this.refusals(errors) };
  }

  async send(): Promise<Outcome | undefined> {
    const before = { sent: confirmations(), step: this.step(), errors: this.errors() };
    const button = await waitFor(() => this.enabled(SEND), this.waits.page);
    if (button === undefined) return skipped('answerRefused', this.refusals([]));
    const invalid = this.listenForInvalid();
    await this.watch.sending();
    button.click();
    const end = await this.untilEnd(() => this.ending(before, invalid));
    return end === 'goesOn' ? undefined : end;
  }

  /**
   * How an application ended whose send button was pressed before this page loaded.
   * @example await form.endAfterSending() // { kind: 'sent' } on the site's page of thanks
   */
  async endAfterSending(): Promise<Outcome> {
    const sent = await waitFor(() => confirmations() > 0 || undefined, this.waits.load);
    return { kind: sent === true ? 'sent' : 'unconfirmed' };
  }

  /** Nothing to close: the form is a page of its own. */
  async close(): Promise<void> {
    this.groups = [];
  }

  private form(): Element | undefined {
    return document.querySelector(this.recipe.form) ?? undefined;
  }

  private requireForm(): Element {
    const form = this.form();
    if (form === undefined) throw new Error(`Expected a form at ${this.recipe.form}, found none`);
    return form;
  }

  private begin(): HTMLAnchorElement | undefined {
    if (this.recipe.begin === undefined) return undefined;
    return document.querySelector<HTMLAnchorElement>(this.recipe.begin) ?? undefined;
  }

  private arrival(): Arrival | undefined {
    if (this.recipe.signIn?.test(location.href)) return 'signIn';
    if (this.hasForm()) return 'form';
    if (saysApplied()) return 'alreadyApplied';
    return this.begin() ?? (saysClosed() ? 'closed' : undefined);
  }

  private hasForm(): boolean {
    const form = this.form();
    const elsewhere = this.recipe.formAt?.test(location.href) === false;
    if (form === undefined || elsewhere || this.action() === 'none') return false;
    return this.resumeField() !== undefined || readGroups(form, this.recipe).length > 0;
  }

  private async withOptions({ question, parts, drawn }: FieldGroup): Promise<Question> {
    if (!drawn || question.kind === 'search') return question;
    const known = this.listed.get(question.id);
    const options = known ?? (await this.listOf(parts[0]).readOptions());
    this.listed.set(question.id, options);
    return options.length === 0 ? { ...question, kind: 'search' } : { ...question, options };
  }

  private listOf(control: HTMLElement): DrawnList {
    return new DrawnList(control, this.recipe.options, this.waits);
  }

  private async pickFrom({ parts }: FieldGroup, { kind }: Question, answer: string): Promise<void> {
    const list = this.listOf(parts[0]);
    await (kind === 'search' ? list.search(answer) : list.pick(answer));
  }

  private resumeField(): HTMLInputElement | undefined {
    if (this.recipe.resume === undefined) return undefined;
    return this.form()?.querySelector<HTMLInputElement>(this.recipe.resume) ?? undefined;
  }

  /** Whether the site took the resume, once it says so. */
  private resumeEnd(fileName: string): boolean | undefined {
    if (refusesResume()) return false;
    const { resumeBusy } = this.recipe;
    const busy = resumeBusy !== undefined && all(document, resumeBusy).some(isShown);
    return (!busy && textOf(this.form()).includes(fileName)) || undefined;
  }

  private action(): FormPage['action'] {
    if (this.button(SEND) !== undefined) return 'send';
    return this.button(ADVANCE) === undefined ? 'none' : 'advance';
  }

  private button(name: RegExp): HTMLButtonElement | undefined {
    const buttons = all<HTMLButtonElement>(this.form() ?? document, BUTTONS).filter(isShown);
    return buttons.find((button) => name.test(textOf(button) || button.value));
  }

  private enabled(name: RegExp): HTMLButtonElement | undefined {
    const button = this.button(name);
    return button?.disabled === false ? button : undefined;
  }

  private step(): Step {
    const form = this.form();
    const groups = form === undefined ? [] : readGroups(form, this.recipe);
    return { action: this.action(), labels: groups.map(({ question }) => question.label) };
  }

  /** Whether the form went on. Fields that only went away may be a page still busy with this step. */
  private isPast(before: Step): boolean {
    const { action, labels } = this.step();
    const otherAction = action !== 'none' && action !== before.action;
    return otherAction || labels.some((label) => !before.labels.includes(label));
  }

  private errors(): string[] {
    const form = this.form();
    if (form === undefined) return [];
    const groups = readGroups(form, this.recipe);
    const shown = all(form, this.recipe.errors).filter((part) => isShown(part) && textOf(part));
    return [...new Set(shown.map((part) => named(part, groups)))];
  }

  private newErrors(before: readonly string[]): string[] {
    return this.errors().filter((error) => !before.includes(error));
  }

  /** What the site says is wrong or, when it only keeps its button off, the questions still open. */
  private refusals(before: readonly string[]): string[] {
    const errors = this.newErrors(before);
    const form = this.form();
    if (errors.length > 0 || form === undefined) return errors;
    const questions = readGroups(form, this.recipe).map(({ question }) => question);
    return questions.filter((asked) => asked.required && asked.current === '').map(labelOf);
  }

  /** The browser itself refuses to send a form with an empty field, and names each one with this event. */
  private listenForInvalid(): Set<string> {
    const labels = new Set<string>();
    const note = (event: Event) => {
      const part = event.target as Element;
      const group = this.groups.find(({ parts }) =>
        parts.some((own) => own.contains(part) || own.parentElement?.contains(part)),
      );
      labels.add(group?.question.label ?? part.getAttribute('name') ?? part.id);
    };
    this.form()?.addEventListener('invalid', note, { capture: true });
    return labels;
  }

  private ending(
    before: BeforeSending,
    invalid: ReadonlySet<string>,
  ): Outcome | 'goesOn' | undefined {
    if (saysUnfinished()) return { kind: 'unconfirmed' };
    if (confirmations() > before.sent) return { kind: 'sent' };
    if (saysApplied()) return skipped('alreadyApplied');
    const failed = failure();
    const refused = [...(failed === undefined ? [] : [failed]), ...this.newErrors(before.errors)];
    if (refused.length + invalid.size > 0)
      return skipped('answerRefused', [...refused, ...invalid]);
    return this.isPast(before.step) && this.hasForm() ? 'goesOn' : undefined;
  }

  /** Waits for the end; a check that only a person can pass gets the time a person needs. */
  private async untilEnd(look: () => Outcome | 'goesOn' | undefined): Promise<Outcome | 'goesOn'> {
    const asked = () => asksForPerson() || undefined;
    const early = await waitFor(() => look() ?? asked(), this.waits.send);
    if (early !== true) return early ?? { kind: 'unconfirmed' };
    this.watch.needsPerson();
    const over = () => look() ?? (this.watch.stopped ? ({ kind: 'stopped' } as const) : undefined);
    const late = await waitFor(over, this.waits.person);
    return late ?? (asksForPerson() ? skipped('humanCheck') : { kind: 'unconfirmed' });
  }
}

/** What the page turned out to be: the form, the link that leads to it, or why there is none. */
type Arrival = 'form' | HTMLAnchorElement | SkipReason;

/** One step of a form that has several on the same page. */
interface Step {
  readonly action: FormPage['action'];
  readonly labels: readonly string[];
}

/** What the page showed right before the send. */
interface BeforeSending {
  readonly sent: number;
  readonly step: Step;
  readonly errors: readonly string[];
}

function obstacleOf(arrival: 'form' | SkipReason | undefined): SkipReason | undefined {
  return arrival === 'form' ? undefined : (arrival ?? 'formDidNotOpen');
}

/** Goes to the form on this same tab, which is the one the application is followed on. */
function follow(link: HTMLAnchorElement): void {
  link.removeAttribute('target');
  link.click();
}

function labelOf(question: Question): string {
  return question.label;
}

/** A remark of the site with the question it stands under, if it stands under one. */
function named(remark: Element, groups: readonly FieldGroup[]): string {
  let box = remark.parentElement;
  for (let level = 0; box !== null && level < ERROR_LEVELS; level += 1) {
    const around = box;
    const near = groups.filter(({ parts }) => parts.some((part) => around.contains(part)));
    if (near.length === 1) return `${near[0].question.label}: ${textOf(remark)}`;
    if (near.length > 1) break;
    box = box.parentElement;
  }
  return textOf(remark);
}

function fill(parts: readonly HTMLElement[], { kind }: Question, answer: string): void {
  const [first] = parts;
  if (kind === 'text') return writeValue(first as ValueField, answer);
  if (kind === 'checkbox') return tick(first as HTMLInputElement);
  if (first instanceof HTMLSelectElement) return choose(first, answer);
  const options = parts.length === 1 && !first.matches('input') ? all(first, 'button') : parts;
  const wanted = kind === 'choices' ? answer.split(SEVERAL).map((part) => part.trim()) : [answer];
  for (const option of options as readonly HTMLElement[]) {
    if (!wanted.includes(optionLabel(option))) continue;
    if (option instanceof HTMLInputElement) tick(option);
    else option.click();
  }
}

function tick(box: HTMLInputElement): void {
  if (!box.checked) box.click();
}

function choose(list: HTMLSelectElement, answer: string): void {
  const option = [...list.options].find((candidate) => textOf(candidate) === answer);
  if (option !== undefined) writeValue(list, option.value);
}
