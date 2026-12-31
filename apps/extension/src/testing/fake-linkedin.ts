/** A page of the fake form: its fields as LinkedIn draws them, or the choice of resume. */
export type FakeFormPage = string | { readonly storedResumes: readonly string[] };

/** A job of the fake search. */
export interface FakeJob {
  readonly id: string;
  readonly company: string;
  readonly applied?: boolean;
  /** The company takes no more applications. */
  readonly closed?: boolean;
  /** The user began this application before, so the site offers to go on instead of to apply. */
  readonly started?: boolean;
  readonly easyApply?: boolean;
  /** Where the company takes applications, for a job without Easy Apply. */
  readonly address?: string;
  readonly pages?: readonly FakeFormPage[];
}

const RESUME_NAME = 'jobs-document-upload';

/** A typed question the way LinkedIn draws it, with the place of its remark and its live counter. */
export function typedField(id: string, label: string, required = true): string {
  return `<div><p>${label}${required ? '*' : ''}</p>
    <input id="${id}" aria-label="${label}" ${required ? 'required' : ''} aria-describedby="${id}-info">
    <div id="${id}-info"><p></p><p aria-live="polite"><span>0/20</span></p></div></div>`;
}

/** A yes or no question: each radio is named after the question and its option is the text beside it. */
export function choiceField(name: string, label: string): string {
  const radio = (option: string) =>
    `<div><div><input type="radio" name="${name}" aria-label="${label}"></div><p>${option}</p></div>`;
  return `<div><p>${label}*</p><fieldset role="radiogroup">${radio('Yes')}${radio('No')}</fieldset></div>`;
}

/**
 * LinkedIn's job search and its "Candidatura simplificada", as seen on 2026-12-28: enough of it to run the extension
 * without the site. What it was sent is kept in `sent`.
 * @example new FakeLinkedIn([{ id: '1', company: 'Acme', pages: [typedField('pay', 'Pay')] }])
 */
export class FakeLinkedIn {
  readonly sent: { readonly id: string; readonly answers: readonly string[] }[] = [];
  /** The jobs whose application was closed with its answers saved. */
  readonly saved: string[] = [];
  private readonly answers: string[] = [];

  /** `lists` holds the jobs of each page of results. */
  constructor(private readonly lists: readonly (readonly FakeJob[])[]) {
    document.body.innerHTML =
      '<main><div data-testid="lazy-column"></div><div id="panel"></div></main>';
    this.showList(0);
  }

  /**
   * Shows the page a job has of its own, in the place of the search.
   * @example site.openJobPage({ id: '7', company: 'Acme' })
   */
  openJobPage(job: FakeJob): void {
    this.find('[data-testid=lazy-column]').replaceChildren();
    document.title = `(3) Dev ${job.id} | ${job.company} | LinkedIn`;
    this.fillPanel(job);
  }

  private showList(index: number): void {
    const column = this.find('[data-testid=lazy-column]');
    column.replaceChildren(...this.lists[index].map((job) => this.card(job)));
    if (index + 1 < this.lists.length) {
      column.append(this.button('Próxima', () => this.showList(index + 1), 'next'));
    }
  }

  private card(job: FakeJob): HTMLElement {
    const card = document.createElement('div');
    card.setAttribute('role', 'button');
    card.setAttribute('componentkey', `job-card-component-ref-${job.id}`);
    card.innerHTML = `<p><span>Selecionada, Dev ${job.id}</span><span aria-hidden="true">Dev ${job.id}</span></p>
      <p>${job.company}</p><p>Brasil (Remoto)</p><p>Visto</p>
      <p>${isEasyApply(job) ? 'Candidatura simplificada' : ''}</p>`;
    card.addEventListener('click', () => this.showJob(job));
    return card;
  }

  private showJob(job: FakeJob): void {
    history.replaceState(null, '', `/jobs/search-results/?currentJobId=${job.id}`);
    this.fillPanel(job);
  }

  private fillPanel(job: FakeJob): void {
    const panel = this.find('#panel');
    panel.innerHTML = `<div><a href="/jobs/view/${job.id}/">Dev ${job.id}</a></div>`;
    if (job.applied === true || this.sent.some((sent) => sent.id === job.id)) {
      panel.append('Candidatura enviada há 3 dias');
    } else if (job.closed === true) {
      panel.append('Não aceita mais candidaturas');
    } else if (job.address !== undefined) {
      panel.append(
        this.button('Salvar', () => undefined),
        companyLink(job.address),
      );
    } else {
      panel.append(job.started === true ? this.continueLink(job) : this.applyButton(job));
    }
  }

  private applyButton(job: FakeJob): HTMLElement {
    const apply = this.button('Candidatura simplificada', () => this.showForm(job, 0));
    apply.setAttribute('aria-label', 'Usar a candidatura simplificada para esta vaga');
    return apply;
  }

  private continueLink(job: FakeJob): HTMLElement {
    const link = document.createElement('a');
    link.href = `/jobs/view/${job.id}/apply/?companyName=${job.company}`;
    link.textContent = 'Continuar';
    link.addEventListener('click', (event) => {
      event.preventDefault();
      setTimeout(() => this.showForm(job, 0), 20);
    });
    return link;
  }

  private showForm(job: FakeJob, index: number): void {
    const pages = job.pages ?? [];
    const last = index >= pages.length;
    // The site gives the open form an address of its own, outside the search.
    history.replaceState(null, '', `/jobs/view/${job.id}/apply/`);
    const dialog = this.dialog(`<h2>Candidate-se à empresa ${job.company}</h2>
      <p componentkey="sduiA11y_screenStart">${index + 1} de ${pages.length + 1} páginas</p>
      <div data-sdui-screen="flagship.easyapply.EasyApply">${fieldsOf(pages[index])}</div>`);
    dialog.append(this.dismiss(() => this.askToSave(job)));
    if (typeof pages[index] === 'object') {
      dialog.append(this.button('Carregar currículo', () => openFilePicker()));
    }
    if (last) dialog.append(this.button('Enviar candidatura', () => this.send(job)));
    else {
      const name = index + 1 === pages.length ? 'Avaliar' : 'Avançar';
      dialog.append(this.button(name, () => this.goOn(job, index)));
    }
  }

  private goOn(job: FakeJob, index: number): void {
    if (writeRemarks()) return;
    this.answers.push(...givenAnswers());
    this.showForm(job, index + 1);
  }

  private send(job: FakeJob): void {
    this.sent.push({ id: job.id, answers: this.answers.splice(0) });
    this.dialog('<h2>Candidatura enviada</h2>').append(this.dismiss(() => this.leave(job)));
  }

  private askToSave(job: FakeJob): void {
    this.answers.length = 0;
    const question = this.dialog('<h2>Salvar esta candidatura?</h2>');
    const save = () => {
      this.saved.push(job.id);
      this.leave(job);
    };
    question.append(
      this.button('Descartar', () => this.leave(job)),
      this.button('Salvar', save),
    );
  }

  private leave(job: FakeJob): void {
    this.closeDialogs();
    history.replaceState(null, '', `/jobs/search-results/?currentJobId=${job.id}`);
  }

  private dialog(content: string): HTMLElement {
    this.closeDialogs();
    const dialog = document.createElement('dialog');
    dialog.innerHTML = content;
    document.body.append(dialog);
    // LinkedIn's window is a modal, which blocks clicks outside it; jsdom has no modals.
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    return dialog;
  }

  private closeDialogs(): void {
    document.querySelectorAll('dialog').forEach((dialog) => dialog.remove());
  }

  private dismiss(act: () => void): HTMLElement {
    const button = this.button('', act);
    button.dataset['dialogDismiss'] = '';
    return button;
  }

  private button(name: string, act: () => void, kind?: 'next'): HTMLElement {
    const button = document.createElement('button');
    button.textContent = name;
    if (kind === 'next') button.dataset['testid'] = 'pagination-controls-next-button-visible';
    // The site answers a click a moment later, never at once.
    button.addEventListener('click', () => setTimeout(act, 20));
    return button;
  }

  private find(selector: string): HTMLElement {
    return document.querySelector(selector) as HTMLElement;
  }
}

function isEasyApply({ easyApply, address }: FakeJob): boolean {
  return easyApply !== false && address === undefined;
}

/** LinkedIn sends the candidate through a page that warns about leaving the site. */
function companyLink(address: string): HTMLElement {
  const link = document.createElement('a');
  link.href = `https://www.linkedin.com/safety/go/?url=${encodeURIComponent(address)}&trk=x`;
  link.target = '_blank';
  link.setAttribute('aria-label', 'Candidatar-se no site da empresa');
  link.textContent = 'Candidatar-se';
  return link;
}

function fieldsOf(page: FakeFormPage | undefined): string {
  if (page === undefined || typeof page === 'string') return page ?? '';
  const radios = page.storedResumes.map((name) => resumeRadio(name, false).outerHTML);
  return `<fieldset role="radiogroup"><div id="easyApplyUploadedResumeRef">${radios.join('')}</div></fieldset>`;
}

function resumeRadio(name: string, checked: boolean): HTMLInputElement {
  const radio = document.createElement('input');
  radio.type = 'radio';
  radio.name = RESUME_NAME;
  radio.setAttribute('aria-label', name);
  radio.toggleAttribute('checked', checked);
  return radio;
}

/** Creates the file field at the click and opens it from the page's own code, as LinkedIn does. */
function openFilePicker(): void {
  const field = document.createElement('input');
  field.type = 'file';
  document.body.append(field);
  field.addEventListener('change', () => {
    const name = field.files?.[0]?.name ?? '';
    const stored = document.querySelector('#easyApplyUploadedResumeRef');
    stored?.prepend(resumeRadio(name, true));
    field.remove();
  });
  field.click();
}

/** Writes why it refuses to go on beside each required field left empty; answers whether there was one. */
function writeRemarks(): boolean {
  const empty = [...document.querySelectorAll<HTMLInputElement>('dialog input[required]')].filter(
    (field) => field.value === '',
  );
  for (const field of empty) {
    const remark = document.querySelector(`#${field.id}-info p`);
    if (remark !== null) remark.textContent = 'Este campo é obrigatório';
  }
  const groups = [...document.querySelectorAll('dialog fieldset')].filter(
    (group) => group.querySelector(':checked') === null,
  );
  groups.forEach((group) =>
    group.insertAdjacentHTML('afterend', '<p>Este campo é obrigatório</p>'),
  );
  return empty.length + groups.length > 0;
}

function givenAnswers(): string[] {
  const typed = [...document.querySelectorAll<HTMLInputElement>('dialog input:not([type=radio])')];
  const picked = [...document.querySelectorAll<HTMLInputElement>('dialog input:checked')];
  return [
    ...typed.map((field) => field.value),
    ...picked.map((radio) =>
      radio.name === RESUME_NAME
        ? (radio.getAttribute('aria-label') ?? '')
        : (radio.parentElement?.nextElementSibling?.textContent ?? ''),
    ),
  ];
}
