import { describe, expect, it } from 'vitest';
import { ApplyToJob } from '../../application/apply-to-job';
import { FakeJob, FakeLinkedIn, choiceField, typedField } from '../../testing/fake-linkedin';
import { FakeApproval, FakeControl, PRESET, PROFILE } from '../../testing/fakes';
import { LinkedInForm } from './linkedin-form';

const WAITS = { short: 400, long: 400, settle: 1 };
const RESUME_PAGE = { storedResumes: ['old.pdf', 'cv.pdf'] };

async function apply(job: Partial<FakeJob>, company = 'Acme', approval = new FakeApproval()) {
  const site = new FakeLinkedIn([[{ id: '1', company: 'Acme', ...job }]]);
  document.querySelector<HTMLElement>('[role=button]')!.click();
  const card = { id: '1', title: 'Dev', company, place: '' };
  const applyToJob = new ApplyToJob(new LinkedInForm(WAITS), approval, new FakeControl());
  return { site, outcome: await applyToJob.execute(card, PRESET, PROFILE) };
}

describe('LinkedInForm', () => {
  it('fills every page, sends and closes the confirmation', async () => {
    const pages = [
      RESUME_PAGE,
      typedField('years', 'Há quantos anos você usa C#?') + choiceField('trip', 'Aceita viajar?'),
    ];

    const { site, outcome } = await apply({ pages });

    expect(outcome).toEqual({ kind: 'sent' });
    expect(site.sent).toEqual([{ id: '1', answers: ['cv.pdf', '4', 'Yes'] }]);
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('discards the form of a job with an unknown question', async () => {
    const { site, outcome } = await apply({ pages: [typedField('kafka', 'Usa Kafka?')] });

    expect(outcome).toMatchObject({ reason: 'newQuestions', details: ['Usa Kafka?'] });
    expect([site.sent, site.saved]).toEqual([[], []]);
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('goes on with an application the user had started', async () => {
    const { site, outcome } = await apply({ started: true, pages: [RESUME_PAGE] });

    expect(outcome).toEqual({ kind: 'sent' });
    expect(site.sent).toEqual([{ id: '1', answers: ['cv.pdf'] }]);
  });

  it('keeps an application the user had started when it skips the job', async () => {
    const pages = [typedField('kafka', 'Usa Kafka?')];

    const { site, outcome } = await apply({ started: true, pages });

    expect(outcome).toMatchObject({ reason: 'newQuestions' });
    expect([site.sent, site.saved]).toEqual([[], ['1']]);
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('does not fill the form of another job', async () => {
    const { site, outcome } = await apply({ pages: [] }, 'Outra Empresa');

    expect(outcome).toMatchObject({ reason: 'formDidNotOpen' });
    expect(site.sent).toEqual([]);
  });

  it('does not send when the resume did not attach', async () => {
    const { site, outcome } = await apply({ pages: [{ storedResumes: ['old.pdf'] }] });

    expect(outcome).toMatchObject({ reason: 'answerRefused', details: ['cv.pdf'] });
    expect(site.sent).toEqual([]);
  });

  it('says what the site refused when it stays on the page', async () => {
    new FakeLinkedIn([[{ id: '1', company: 'Acme', pages: [typedField('pay', 'Pay?')] }]]);
    document.querySelector<HTMLElement>('[role=button]')!.click();
    const form = new LinkedInForm(WAITS);
    await form.open({ id: '1', title: '', company: 'Acme', place: '' });

    expect(await form.advance()).toEqual({
      moved: false,
      refused: ['Pay?: Este campo é obrigatório'],
    });
  });

  it('picks an option of a list and ticks a box', async () => {
    const list = '<select id="level"><option>A1</option><option>B2</option></select>';
    document.body.innerHTML = `<dialog open>${list}<input type="checkbox" id="terms"></dialog>`;
    const form = new LinkedInForm(WAITS);
    const [level, terms] = (await form.read()).questions;

    await form.answer(level, 'B2');
    await form.answer(terms, 'yes');

    const { questions } = await form.read();
    expect(questions.map((question) => question.current)).toEqual(['B2', 'yes']);
  });
});
