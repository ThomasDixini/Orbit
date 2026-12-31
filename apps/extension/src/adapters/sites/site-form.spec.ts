import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApplyToJob } from '../../application/apply-to-job';
import { Profile } from '../../domain/profile';
import { FakeInHire, FakeInHireJob, inHireRadios, inHireText } from '../../testing/fake-inhire';
import { FakeApproval, FakeControl, jobCard, PRESET, PROFILE } from '../../testing/fakes';
import { RECIPES } from './recipes';
import { SiteForm, SiteWaits, SiteWatch } from './site-form';

const WAITS: SiteWaits = {
  open: 200,
  search: 200,
  load: 200,
  upload: 200,
  page: 400,
  send: 600,
  person: 400,
  settle: 1,
};

class FakeWatch implements SiteWatch {
  stopped = false;
  readonly told: string[] = [];

  async sending(): Promise<void> {
    this.told.push('sending');
  }

  needsPerson(): void {
    this.told.push('needsPerson');
  }
}

let watch: FakeWatch;

/** jsdom cannot put a file in a field, so the name is all the page gets. */
function pick(field: HTMLInputElement, file: { fileName: string }): void {
  Object.defineProperty(field, 'files', { value: [{ name: file.fileName }], configurable: true });
  field.dispatchEvent(new Event('change', { bubbles: true }));
}

const siteForm = (site: keyof typeof RECIPES = 'InHire') =>
  new SiteForm(RECIPES[site], watch, WAITS, pick);

function apply(profile: Profile = PROFILE, site: keyof typeof RECIPES = 'InHire') {
  const applyToJob = new ApplyToJob(siteForm(site), new FakeApproval(), new FakeControl());
  return applyToJob.execute(jobCard('1'), PRESET, profile);
}

async function applyAt(job: FakeInHireJob, profile = PROFILE) {
  const site = new FakeInHire(job);
  return { site, outcome: await apply(profile) };
}

beforeEach(() => {
  watch = new FakeWatch();
});

afterEach(() => {
  vi.restoreAllMocks();
  history.replaceState(null, '', '/');
});

describe('SiteForm', () => {
  it('fills both tabs, the city after the country, and sends', async () => {
    const { site, outcome } = await applyAt({});

    expect(outcome).toEqual({ kind: 'sent' });
    expect(site.sent).toEqual([
      {
        name: 'Ana Souza Lima',
        email: 'ana@example.com',
        phone: '+5511999990000',
        phoneCountry: 'Brasil +55',
        country: 'Brasil (BR)',
        districtBr: 'Lima - SP',
        salaryExpectation: '5000',
        isIndication: 'false',
        privacyPolicy: 'on',
        resume: 'cv.pdf',
      },
    ]);
    expect(watch.told).toEqual(['sending']);
  });

  it('leaves a job with a question the profile does not settle', async () => {
    const extra = inHireRadios('workModel', 'Aceita ir ao escritório?', ['Sim', 'Não']);

    const { site, outcome } = await applyAt({ extra });

    expect(outcome).toMatchObject({
      reason: 'newQuestions',
      details: ['Aceita ir ao escritório?'],
    });
    expect(site.sent).toEqual([]);
  });

  it('picks the radio of a saved answer', async () => {
    const extra = inHireRadios('trip', 'Aceita viajar?', ['Sim', 'Não']);

    expect((await applyAt({ extra })).site.sent[0]['trip']).toBe('Sim');
  });

  it('does not accept the terms of the company without the user having agreed to it', async () => {
    const { site, outcome } = await applyAt({}, { ...PROFILE, acceptsPrivacyTerms: false });

    expect(outcome).toMatchObject({ reason: 'newQuestions' });
    expect(site.sent).toEqual([]);
  });

  it('never sends without the resume', async () => {
    const site = new FakeInHire();
    site.refusesResume = true;

    expect(await apply()).toMatchObject({ reason: 'answerRefused', details: ['cv.pdf'] });
    expect(site.sent).toEqual([]);
  });

  it('names the questions still open when the button to go on stays off', async () => {
    const answers = [{ question: 'Matrícula', answer: '' }];

    const { outcome } = await applyAt(
      { extra: inHireText('code', 'Matrícula') },
      {
        ...PROFILE,
        answers,
      },
    );

    expect(outcome).toMatchObject({ reason: 'answerRefused', details: ['Matrícula'] });
  });

  it.each([
    ['Você já se inscreveu nesta vaga', { reason: 'alreadyApplied' }],
    ['Erro ao enviar inscrição. Tente novamente.', { reason: 'answerRefused' }],
    ['Sem responder, a inscrição não é finalizada.', { kind: 'unconfirmed' }],
    ['Carregando', { kind: 'unconfirmed' }],
  ])('understands "%s" after the send', async (answer, expected) => {
    expect((await applyAt({ answer })).outcome).toMatchObject(expected);
  });

  describe('opening', () => {
    const open = (html: string, site: keyof typeof RECIPES = 'InHire') => {
      document.body.innerHTML = html;
      return siteForm(site).open();
    };

    it.each([
      ['<p>Esta vaga foi encerrada</p>', 'closed'],
      ['<p>Você já participa dessa vaga</p>', 'alreadyApplied'],
      ['<p>Carregando</p>', 'formDidNotOpen'],
    ])('says why there is no form at %s', async (html, reason) => {
      expect(await open(html)).toBe(reason);
    });

    it('says when the site asks for an account', async () => {
      history.replaceState(null, '', '/candidates/signin');

      expect(await open('<main><button>Continuar</button></main>', 'Gupy')).toBe('signIn');
    });

    it('follows the link of the job page to its form, on the same tab', async () => {
      const link = '<a data-testid="apply-link" target="_blank" href="/apply">Candidatar-se</a>';
      document.body.innerHTML = `<main>${link}</main>`;
      let target: string | null = '';
      document.querySelector('a')!.addEventListener('click', (event) => {
        event.preventDefault();
        target = (event.currentTarget as Element).getAttribute('target');
        history.replaceState(null, '', '/candidates/applications/1/steps/2/form');
        document.querySelector('main')!.innerHTML =
          '<label for="a">Cidade</label><input id="a"><button>Continuar</button>';
      });
      const form = siteForm('Gupy');

      expect(form.isHere()).toBe(true);
      expect(await form.open()).toBeUndefined();
      expect(target).toBeNull();
    });
  });

  describe('after the send', () => {
    const FORM = `<form id="application-form"><label class="label" for="a">Aceita viajar?*</label>
      <input id="a"><p id="a-error"></p><button type="button">Submit application</button></form>`;

    function sendAt(onSend: () => void) {
      document.body.innerHTML = FORM;
      document.querySelector('button')!.addEventListener('click', () => setTimeout(onSend, 20));
      return apply(PROFILE, 'Greenhouse');
    }

    it('says what the site found wrong, with its question', async () => {
      const outcome = await sendAt(() => {
        document.querySelector('#a-error')!.textContent = 'Resposta curta demais';
      });

      expect(outcome).toMatchObject({
        reason: 'answerRefused',
        details: ['Aceita viajar?: Resposta curta demais'],
      });
    });

    it('names the field the browser itself refuses', async () => {
      const outcome = await sendAt(() => {
        document.querySelector('#a')!.dispatchEvent(new Event('invalid'));
      });

      expect(outcome).toMatchObject({ reason: 'answerRefused', details: ['Aceita viajar?'] });
    });

    it('does not take a form that is busy for one with more questions', async () => {
      const outcome = await sendAt(() => {
        document.querySelector<HTMLInputElement>('#a')!.disabled = true;
        setTimeout(() => (document.body.textContent = 'Thank you for applying'), 200);
      });

      expect(outcome).toEqual({ kind: 'sent' });
      expect(watch.told).toEqual(['sending']);
    });

    it('goes on with the questions the site adds', async () => {
      let sends = 0;
      const outcome = await sendAt(() => {
        sends += 1;
        if (sends === 1)
          document
            .querySelector('button')!
            .insertAdjacentHTML(
              'beforebegin',
              '<label class="label" for="b">City*</label><input id="b">',
            );
        else document.body.textContent = 'Application submitted!';
      });

      expect([outcome, sends]).toEqual([{ kind: 'sent' }, 2]);
    });

    /** The challenge of a check, which jsdom would draw without a size. */
    function showCheck(): void {
      const check = document.createElement('iframe');
      check.src = 'https://newassets.hcaptcha.com/captcha/v1/challenge';
      vi.spyOn(check, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 500));
      document.body.append(check);
    }

    it('leaves the job to the user when nobody proves to be a person', async () => {
      expect(await sendAt(showCheck)).toMatchObject({ reason: 'humanCheck' });
      expect(watch.told).toEqual(['sending', 'needsPerson']);
    });

    it('goes on once the user proved to be a person', async () => {
      const outcome = await sendAt(() => {
        showCheck();
        setTimeout(() => (document.body.textContent = 'Application submitted!'), 100);
      });

      expect(outcome).toEqual({ kind: 'sent' });
    });

    it('stops waiting for a person when the user stops the run', async () => {
      const outcome = await sendAt(() => {
        showCheck();
        watch.stopped = true;
      });

      expect(outcome).toEqual({ kind: 'stopped' });
    });

    it.each([
      ['Application submitted!', 'sent'],
      ['Something else', 'unconfirmed'],
    ])('reads "%s" on the page that loads after the send', async (words, kind) => {
      document.body.textContent = words;

      expect(await siteForm('Lever').endAfterSending()).toEqual({ kind });
    });
  });
});
