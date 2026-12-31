import { describe, expect, it } from 'vitest';
import {
  FakeApproval,
  FakeControl,
  FakeForm,
  formPage,
  jobCard,
  PRESET,
  PROFILE,
  question,
} from '../testing/fakes';
import { ApplyToJob } from './apply-to-job';

const run = (form: FakeForm, approval = new FakeApproval(), control = new FakeControl()) =>
  new ApplyToJob(form, approval, control).execute(jobCard('1'), PRESET, PROFILE);

describe('ApplyToJob', () => {
  it('attaches the resume once, answers and sends', async () => {
    const pages = [
      formPage({ asksForResume: true }),
      formPage({ questions: [question()] }),
      formPage({ asksForResume: true, action: 'send' }),
    ];
    const form = new FakeForm(pages);

    expect(await run(form)).toEqual({ kind: 'sent' });
    expect(form.attached).toEqual(['cv.pdf']);
    expect(form.answered).toEqual(['Aceita viajar? Sim, sem problema']);
    expect(form.closes).toBe(1);
  });

  it('leaves the job and names every required question it cannot answer', async () => {
    const questions = [question({ label: 'Usa Kafka?' }), question({ label: 'Usa Go?' })];
    const form = new FakeForm([formPage({ questions, action: 'send' })]);

    expect(await run(form)).toMatchObject({
      reason: 'newQuestions',
      details: ['Usa Kafka?', 'Usa Go?'],
    });
    expect(form.sends).toBe(0);
  });

  it('goes on without an answer to an optional question', async () => {
    const questions = [question({ label: 'Usa Kafka?', required: false })];

    expect(await run(new FakeForm([formPage({ questions, action: 'send' })]))).toEqual({
      kind: 'sent',
    });
  });

  it('does not type again what the site already has', async () => {
    const form = new FakeForm([
      formPage({ questions: [question({ label: 'E-mail', current: 'a@b.c' })], action: 'send' }),
    ]);

    await run(form);

    expect(form.answered).toEqual([]);
  });

  it('says what the site refused when the page does not change', async () => {
    const form = new FakeForm([formPage()]);
    form.refuses = ['Pretensão salarial: Valor inválido'];

    expect(await run(form)).toMatchObject({
      reason: 'answerRefused',
      details: ['Pretensão salarial: Valor inválido'],
    });
  });

  it('never sends without the resume', async () => {
    const form = new FakeForm([formPage({ asksForResume: true, action: 'send' })]);
    form.attaches = false;

    expect(await run(form)).toMatchObject({ reason: 'answerRefused', details: ['cv.pdf'] });
    expect(form.sends).toBe(0);
  });

  it('does not send when the user declines', async () => {
    const form = new FakeForm([formPage({ action: 'send' })]);

    expect(await run(form, new FakeApproval(false))).toMatchObject({ reason: 'declined' });
    expect(form.sends).toBe(0);
  });

  it('tells a send the site did not confirm apart', async () => {
    const form = new FakeForm([formPage({ action: 'send' })]);
    form.endings = [{ kind: 'unconfirmed' }];

    expect(await run(form)).toEqual({ kind: 'unconfirmed' });
  });

  it('stops before sending when the user stops the run', async () => {
    const control = new FakeControl();
    control.stopped = true;
    const form = new FakeForm([formPage({ action: 'send' })]);

    expect(await run(form, new FakeApproval(), control)).toEqual({ kind: 'stopped' });
    expect(form.sends).toBe(0);
  });

  it('reads the page again for the questions an answer brings up, and gives each answer once', async () => {
    const [country, city] = [question({ id: 'a' }), question({ id: 'b', label: 'Cidade' })];
    const form = new FakeForm([formPage({ questions: [country], action: 'send' })]);
    form.adds = [city];

    expect(await run(form)).toEqual({ kind: 'sent' });
    expect(form.answered).toEqual(['Aceita viajar? Sim, sem problema', 'Cidade Lima']);
  });

  it('answers what the site asks after the send', async () => {
    const form = new FakeForm([
      formPage({ action: 'send' }),
      formPage({ questions: [question()], action: 'send' }),
    ]);
    form.endings = [undefined, { kind: 'sent' }];

    expect(await run(form)).toEqual({ kind: 'sent' });
    expect([form.sends, form.answered.length]).toEqual([2, 1]);
  });

  it('never takes a job for skipped once the site has the application', async () => {
    const extra = formPage({ questions: [question({ label: 'Usa Go?' })], action: 'send' });
    const form = new FakeForm([formPage({ action: 'send' }), extra]);
    form.endings = [undefined];

    expect(await run(form)).toEqual({ kind: 'unconfirmed' });
  });

  it('gives up on a form that never ends or has no way on', async () => {
    expect(await run(new FakeForm([formPage()]))).toMatchObject({ reason: 'formDidNotEnd' });
    expect(await run(new FakeForm([formPage({ action: 'none' })]))).toMatchObject({
      reason: 'formDidNotEnd',
    });
  });

  it('says why the form did not open', async () => {
    const form = new FakeForm([formPage()]);
    form.obstacle = 'signIn';

    expect(await run(form)).toMatchObject({ reason: 'signIn' });
  });
});
