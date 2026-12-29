import { beforeEach, describe, expect, it } from 'vitest';
import { choiceField, typedField } from '../../testing/fake-linkedin';
import { readQuestions, readRefusals } from './form-reader';

const show = (html: string): HTMLElement => {
  document.body.innerHTML = html;
  return document.body;
};

beforeEach(() => document.body.replaceChildren());

describe('readQuestions', () => {
  it('reads a typed question', () => {
    expect(readQuestions(show(typedField('pay', 'Pretensão salarial?')))).toEqual([
      {
        id: 'field:pay',
        label: 'Pretensão salarial?',
        kind: 'text',
        required: true,
        options: [],
        current: '',
      },
    ]);
  });

  it('reads a choice whose radios are all named after the question', () => {
    expect(readQuestions(show(choiceField('azure', 'Do you use Azure?')))).toEqual([
      {
        id: 'group:azure',
        label: 'Do you use Azure?',
        kind: 'choice',
        required: true,
        options: ['Yes', 'No'],
        current: '',
      },
    ]);
  });

  it('reads a list by its label, with the option chosen now', () => {
    const list = `<label for="mail">Email*</label>
      <select id="mail"><option>a@b.c</option><option selected>d@e.f</option></select>`;

    expect(readQuestions(show(list))[0]).toMatchObject({
      label: 'Email',
      required: true,
      options: ['a@b.c', 'd@e.f'],
      current: 'd@e.f',
    });
  });

  it('reads an optional box to tick', () => {
    const box = '<input type="checkbox" id="top" checked><label for="top">Seguir a empresa</label>';

    expect(readQuestions(show(box))[0]).toMatchObject({
      label: 'Seguir a empresa',
      kind: 'checkbox',
      required: false,
      current: 'yes',
    });
  });

  it('leaves out the choice of resume', () => {
    const resumes = `<fieldset><div id="easyApplyUploadedResumeRef">
      <input type="radio" name="cv" aria-label="cv.pdf"></div></fieldset>`;

    expect(readQuestions(show(resumes))).toEqual([]);
  });
});

describe('readRefusals', () => {
  it('reads the remark of each field, without the live counter', () => {
    const form = show(typedField('pay', 'Pretensão?') + choiceField('azure', 'Usa Azure?'));
    form.querySelector('#pay-info p')!.textContent = 'Valor inválido';
    form.querySelector('fieldset')!.insertAdjacentHTML('afterend', '<p>Campo obrigatório</p>');

    expect(readRefusals(form)).toEqual([
      'Pretensão?: Valor inválido',
      'Usa Azure?: Campo obrigatório',
    ]);
  });

  it('says nothing of a page without remarks, even with another question below', () => {
    const form = show(choiceField('a', 'Usa Azure?') + choiceField('b', 'Usa AWS?'));

    expect(readRefusals(form)).toEqual([]);
  });
});
