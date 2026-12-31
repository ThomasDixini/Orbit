import { textOf } from '../adapters/page/dom';

/** What sets one company's form apart. */
export interface FakeInHireJob {
  /** Questions of the first tab besides the usual ones, as InHire draws them. */
  readonly extra?: string;
  /** What the page says after the send. */
  readonly answer?: string;
  /** Told of each application, for a page that is closed right after it. */
  onSent?(answers: Record<string, string>): void;
}

const CITIES = ['Campinas do Sul - RS', 'Lima Duarte - MG', 'Lima - SP', 'Limeira - SP'];
const COUNTRIES = ['Brasil (BR)', 'Peru (PE)'];
const GENDERS = ['Mulher cisgênero', 'Prefiro não responder'];
const SENT = 'Inscrição feita com sucesso!';

/** A typed question the way InHire draws it. */
export function inHireText(name: string, label: string, value = ''): string {
  return `<div data-component-name="Field"><label data-component-name="Label" for="${name}">${label}<span
    data-component-name="Text">*</span></label><div><input id="${name}" name="${name}" value="${value}"></div>
    <div data-component-name="AssistiveContent"></div></div>`;
}

/** A question with radios; InHire does not tie its title to them. */
export function inHireRadios(name: string, label: string, options: readonly string[]): string {
  const radios = options.map(
    (option) => `<label data-component-name="Radio"><input type="radio" role="radio" name="${name}"
      value="${option}"><span tabindex="0"></span><span>${option}</span></label>`,
  );
  return `<div data-component-name="Flex"><label data-component-name="Label">${label}<span
    data-component-name="Text">*</span></label><div role="radiogroup">${radios.join('')}</div></div>`;
}

function list(name: string, label: string, mark = '*'): string {
  return `<div data-component-name="Field"><label data-component-name="Label" for="${name}">${label}<span
    data-component-name="Text">${mark}</span></label><div data-component-name="Dropdown" name="${name}" id="${name}">
    <div class="react-dropdown-select" tabindex="0"><div class="react-dropdown-select-content">Selecione</div>
    <input name="${name}" tabindex="-1" value=""></div></div><div data-component-name="AssistiveContent"></div></div>`;
}

/**
 * The application form of a company on InHire, as seen on 2026-12-29: two tabs, lists that exist only while open, a
 * city that asks for the country first and a button that stays off until the tab is filled.
 */
export class FakeInHire {
  /** What each application was sent with. */
  readonly sent: Record<string, string>[] = [];
  /** Whether the site refuses the resume. */
  refusesResume = false;

  constructor(private readonly job: FakeInHireJob = {}) {
    document.body.innerHTML = `<h1>Dev .NET</h1><form data-component-name="JobForm">
      <div data-component-name="Flex"><span data-component-name="Text">Candidatar-se para a vaga</span></div>
      <div id="information">${this.information()}<button type="button" id="advance">Avançar</button></div>
      <div id="diversity" hidden>${this.diversity()}<button type="submit" id="send">Continuar inscrição</button></div>
      </form>`;
    this.listen();
    this.settle();
  }

  private information(): string {
    return `${inHireText('name', 'Nome completo')}${inHireText('email', 'Seu melhor email')}
      <div data-component-name="Flex"><label data-component-name="Label">Celular com DDD<span
        data-component-name="Text">*</span></label><div><div name="phoneCountry"><div class="react-dropdown-select"
        tabindex="0"><input name="phoneCountry" tabindex="-1" value="Brasil +55"></div></div>
        <input id="phone" name="phone" type="tel" value="+55"></div></div>
      ${list('country', 'País de origem')}<div id="city"><div data-component-name="Field">
        <label data-component-name="Label" for="district">Cidade<span data-component-name="Text">*</span></label>
        <input id="district" name="district" disabled></div></div>
      <div data-component-name="Flex"><label data-component-name="Label">Currículo<span>*</span></label></div>
      <span id="file"></span><input type="file" name="resume">
      ${inHireText('salaryExpectation', 'Pretensão salarial como CLT')}${this.job.extra ?? ''}
      <div data-component-name="Flex"><span data-component-name="Text">Você foi indicado por alguém?</span>
        <div role="radiogroup"><label><input type="radio" name="isIndication" value="false" checked><span>Não</span>
        </label><label><input type="radio" name="isIndication" value="true"><span>Sim</span></label></div></div>`;
  }

  private diversity(): string {
    return `${list('questionsDiversity.genderIdentity', 'Qual é a sua identidade de gênero?', '')}
      <label data-component-name="Checkbox" for="privacyPolicy"><input id="privacyPolicy" type="checkbox"
        name="privacyPolicy"><span>Ao fornecer seus dados pessoais, você concorda com a política</span></label>`;
  }

  private listen(): void {
    const form = this.part('form');
    form.addEventListener('change', (event) => {
      if ((event.target as Element).matches('[name=resume]')) this.takeResume();
      this.settle();
    });
    form.addEventListener('click', (event) => this.pressed(event.target as Element));
    document.body.addEventListener('click', (event) => {
      if (event.target === document.body) this.closeLists();
    });
    // The site answers a click a moment later, never at once.
    this.part('#advance').addEventListener('click', () =>
      setTimeout(() => this.showDiversity(), 20),
    );
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      setTimeout(() => this.send(), 20);
    });
  }

  private pressed(target: Element): void {
    const drawn = target.closest<HTMLElement>('.react-dropdown-select');
    if (drawn === null || target.closest('[role=list]') !== null) return;
    const name = drawn.querySelector('input')?.name ?? '';
    const options = { country: COUNTRIES, districtBr: CITIES }[name] ?? GENDERS;
    this.closeLists();
    const open = document.createElement('div');
    open.setAttribute('role', 'list');
    open.innerHTML = '<input placeholder="Pesquisar"><div></div>';
    const search = open.querySelector('input') as HTMLInputElement;
    search.addEventListener('input', () => this.drawOptions(drawn, open, options, search.value));
    drawn.append(open);
    this.drawOptions(drawn, open, options, '');
  }

  private drawOptions(
    drawn: HTMLElement,
    open: HTMLElement,
    options: readonly string[],
    wanted: string,
  ): void {
    const found = options.filter((option) => option.startsWith(wanted));
    const buttons = found.map((option) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('role', 'option');
      button.setAttribute('aria-label', option);
      button.textContent = option;
      button.addEventListener('click', () => this.choose(drawn, option));
      return button;
    });
    open.lastElementChild?.replaceChildren(...buttons);
  }

  private choose(drawn: HTMLElement, option: string): void {
    const kept = drawn.querySelector('input') as HTMLInputElement;
    kept.value = option;
    (drawn.querySelector('.react-dropdown-select-content') as HTMLElement).textContent = option;
    this.closeLists();
    if (kept.name === 'country') this.part('#city').innerHTML = list('districtBr', 'Cidade');
    this.settle();
  }

  private closeLists(): void {
    document.querySelectorAll('[role=list]').forEach((open) => open.remove());
  }

  private takeResume(): void {
    const field = this.part<HTMLInputElement>('[name=resume]');
    const name = field.files?.[0]?.name ?? '';
    this.part('#file').textContent = this.refusesResume
      ? 'Tentar anexar o currículo novamente'
      : name;
  }

  private settle(): void {
    const answers = this.answers();
    const [filled, agreed] = [Object.values(answers).every(Boolean), 'privacyPolicy' in answers];
    this.part<HTMLButtonElement>('#advance').disabled = !filled;
    this.part<HTMLButtonElement>('#send').disabled = !filled || !agreed;
  }

  private answers(): Record<string, string> {
    const fields = [...document.querySelectorAll<HTMLInputElement>('form input[name]')].filter(
      (field) => !field.name.startsWith('questionsDiversity') && field.name !== 'resume',
    );
    const typed = fields.filter((field) => !field.matches('[type=radio],[type=checkbox]'));
    const picked = fields.filter((field) => field.checked);
    const radios = [
      ...new Set(fields.filter((field) => field.type === 'radio').map((r) => r.name)),
    ];
    return Object.fromEntries([
      ...radios.map((name) => [name, '']),
      ...[...typed, ...picked].map((field) => [field.name, field.value]),
      ['resume', textOf(document.querySelector('#file'))],
    ]);
  }

  private showDiversity(): void {
    this.part('#information').hidden = true;
    this.part('#diversity').hidden = false;
  }

  private send(): void {
    this.sent.push(this.answers());
    this.job.onSent?.(this.answers());
    document.body.innerHTML = `<p>${this.job.answer ?? SENT}</p>`;
  }

  private part<T extends HTMLElement = HTMLElement>(selector: string): T {
    return document.querySelector(selector) as T;
  }
}
