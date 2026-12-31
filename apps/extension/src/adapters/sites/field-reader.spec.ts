import { describe, expect, it } from 'vitest';
import { Question } from '../../domain/question';
import { readGroups } from './field-reader';
import { RECIPES } from './recipes';

/** What the reader makes of a form, without what each case leaves at its usual value. */
function read(site: keyof typeof RECIPES, id: string, html: string): Partial<Question>[] {
  document.body.innerHTML = `<form id="${id}">${html}</form>`;
  const form = document.querySelector('form')!;
  return readGroups(form, RECIPES[site]).map(({ question }) => question);
}

describe('readGroups', () => {
  it('reads the fields of Greenhouse and leaves out the parts of the phone and of the lists', () => {
    const questions = read(
      'Greenhouse',
      'application-form',
      `<div><label class="label" for="first_name">Nome<span aria-hidden="true">*</span></label>
        <input id="first_name" aria-required="true" autocomplete="given-name"></div>
      <fieldset><div><label class="label" for="phone">Telefone*</label><div><div class="iti__country-container">
        <input type="search" role="combobox"></div><input id="phone" type="tel" value="+55"></div></div></fieldset>
      <div><label class="label" for="q1">Escolaridade</label><div><div class="select__control">
        <div class="select__single-value">Superior</div><input id="q1" role="combobox" aria-required="true"></div>
        <input required tabindex="-1" aria-hidden="true"></div></div>`,
    );

    expect(questions).toMatchObject([
      { id: 'first_name', label: 'Nome', required: true, namePart: 'given', kind: 'text' },
      { id: 'phone', label: 'Telefone', required: true, current: '' },
      { id: 'q1', label: 'Escolaridade', required: true, kind: 'choice', current: 'Superior' },
    ]);
  });

  it('reads boxes under one title as a question with several answers', () => {
    const [question] = read(
      'Greenhouse',
      'application-form',
      `<fieldset aria-required="true"><legend class="label">Como nos conheceu?</legend>
        <div><input type="checkbox" id="a" name="q[]" checked><label for="a">Amigos</label></div>
        <div><input type="checkbox" id="b" name="q[]"><label for="b">LinkedIn</label></div></fieldset>`,
    );

    expect(question).toMatchObject({
      label: 'Como nos conheceu?',
      kind: 'choices',
      required: true,
      options: ['Amigos', 'LinkedIn'],
      current: 'Amigos',
    });
  });

  it('reads the questions of Lever: lists, radios and the terms at the end', () => {
    const questions = read(
      'Lever',
      'application-form',
      `<ul><li><label><div class="application-label">Full name<span class="required">✱</span></div>
        <div><input name="name" required></div></label></li>
      <li><div class="application-label">Level<span class="required">✱</span></div><select name="f1">
        <option value="">Select...</option><option value="B2" selected>B2</option></select></li>
      <li><div class="application-label">Visa?</div><ul><li><label><input type="radio" name="f2" value="Yes">
        <span>Yes</span></label></li><li><label><input type="radio" name="f2" value="No"><span>No</span></label>
        </li></ul></li></ul>
      <div><label><input type="checkbox" name="consent[store]" required><span>I agree</span></label>
        <label><input type="checkbox" name="consent[marketing]"><span>Contact me</span></label></div>`,
    );

    expect(questions).toMatchObject([
      { label: 'Full name', required: true },
      { label: 'Level', kind: 'choice', options: ['B2'], current: 'B2' },
      { label: 'Visa?', kind: 'choice', required: false, options: ['Yes', 'No'], current: '' },
      { label: 'I agree', kind: 'checkbox', required: true },
      { label: 'Contact me', kind: 'checkbox', required: false },
    ]);
  });

  it('reads the buttons of Ashby and passes over the field that only reads a resume', () => {
    const title = 'class="_heading_1 _required_1 ashby-application-form-question-title"';
    const questions = read(
      'Ashby',
      'form',
      `<div class="ashby-application-form-autofill-pane"><input name="autofill"></div>
      <div><label ${title}>Based in Brazil?</label><div class="ashby-application-form-input-yesno">
        <button type="button" aria-pressed="true">Yes</button><button type="button" aria-pressed="false">No</button>
        <input type="checkbox" tabindex="-1" name="q"></div></div>
      <div><label ${title}>Your Location</label><div><input role="combobox"></div></div>`,
    );

    expect(questions).toMatchObject([
      { label: 'Based in Brazil?', kind: 'choice', options: ['Yes', 'No'], current: 'Yes' },
      { id: 'Your Location', label: 'Your Location', required: true, kind: 'choice' },
    ]);
  });

  it('never takes the title of another question', () => {
    const questions = read(
      'InHire',
      'form',
      `<div data-component-name="Flex"><div><label data-component-name="Label">CPF*</label><input name="cpf"></div>
        <div><label><input type="checkbox" name="foreign"><span>Não sou brasileiro</span></label></div></div>`,
    );

    expect(questions.map(({ label }) => label)).toEqual(['CPF', 'Não sou brasileiro']);
  });

  it('leaves out what the page hides', () => {
    expect(read('Gupy', 'form', '<div hidden><label>A <input name="a"></label></div>')).toEqual([]);
  });
});
