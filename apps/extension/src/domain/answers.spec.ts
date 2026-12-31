import { describe, expect, it } from 'vitest';
import { PROFILE, question } from '../testing/fakes';
import { answerFor } from './answers';
import { withAnswer } from './profile';

const text = (label: string, current = '') => answerFor(question({ label, current }), PROFILE);

describe('answerFor', () => {
  it('uses the saved answer, however the question is written', () => {
    expect(text('ACEITA VIAJAR *')).toBe('Sim, sem problema');
  });

  it('turns a saved yes into the option of the list', () => {
    const asked = question({ kind: 'choice', options: ['Yes', 'No'] });

    expect(answerFor(asked, PROFILE)).toBe('Yes');
  });

  it('ticks a box only with a saved yes', () => {
    expect(answerFor(question({ kind: 'checkbox' }), PROFILE)).toBe('yes');
    expect(answerFor(question({ kind: 'checkbox', label: 'Aceito' }), PROFILE)).toBeUndefined();
  });

  it('prefers the saved answer to what the site filled in', () => {
    expect(text('Aceita viajar?', 'Não')).toBe('Sim, sem problema');
  });

  it('keeps what the site filled in when nothing was saved', () => {
    expect(text('Há quantos anos você usa C#?', '5')).toBe('5');
  });

  it('answers the years with a skill', () => {
    expect(text('Há quantos anos você já usa React.js no trabalho?')).toBe('1');
  });

  it('answers the fewest years when the question names several skills', () => {
    expect(text('How many years of experience do you have with .NET and C#?')).toBe('3');
  });

  it('leaves a question that joins a known skill with an unknown one to the user', () => {
    expect(text('Há quantos anos você usa React e Kafka?')).toBeUndefined();
  });

  it('does not guess the years with a skill the profile does not have', () => {
    expect(text('Há quantos anos você já usa Kafka no trabalho?')).toBeUndefined();
  });

  it.each([
    ['Pretensão salarial (CLT)?', '5000'],
    ['Qual é a sua pretensão salarial (PJ)?', '7000'],
    ['Pretensão salarial CLT ou PJ', '6000'],
    ['Qual sua expectativa salarial?', '6000'],
  ])('answers "%s" with %s', (label, expected) => {
    expect(text(label)).toBe(expected);
  });

  it('does not give the pay in reais for another currency or period', () => {
    expect(text('Expected salary in USD')).toBeUndefined();
    expect(text('Pretensão salarial por hora')).toBeUndefined();
  });

  it('answers the city', () => {
    expect(text('What is your current location?')).toBe('Lima');
  });

  it('leaves a choice without a matching option unanswered', () => {
    const asked = question({ kind: 'choice', options: ['Talvez'] });

    expect(answerFor(asked, PROFILE)).toBeUndefined();
  });
});

describe('answerFor, on the site of a company', () => {
  const pick = (label: string, options: readonly string[], required = true) =>
    answerFor(question({ kind: 'choice', label, options, required }), PROFILE);
  const consent = (label: string, required = true, profile = PROFILE) =>
    answerFor(question({ kind: 'checkbox', label, required }), profile);

  it('gives the contact of the user', () => {
    expect(text('Seu melhor email')).toBe('ana@example.com');
  });

  it('searches the city with its state', () => {
    expect(answerFor(question({ kind: 'search', label: 'Location (City)' }), PROFILE)).toBe(
      'Lima, SP',
    );
    expect(answerFor(question({ kind: 'search', label: 'Escola' }), PROFILE)).toBeUndefined();
  });

  it('picks the country and the city in their lists', () => {
    expect(pick('País de origem', ['Peru (PE)', 'Brasil (BR)'])).toBe('Brasil (BR)');
    expect(pick('Cidade', ['Limeira - SP', 'Lima - SP'])).toBe('Lima - SP');
  });

  it('gives several saved answers to a question that takes them, all or none', () => {
    const saved = { question: 'Idiomas', answer: 'inglês; Espanhol' };
    const asked = question({ kind: 'choices', label: 'Idiomas', options: ['Inglês', 'Espanhol'] });
    const profile = withAnswer(PROFILE, saved);

    expect(answerFor(asked, profile)).toBe('Inglês; Espanhol');
    expect(answerFor({ ...asked, options: ['Inglês'] }, profile)).toBeUndefined();
  });

  it('prefers not to answer who the user is, and only where an answer is needed', () => {
    const options = ['Mulher', 'Prefiro não responder'];

    expect(pick('Qual é a sua identidade de gênero?', options)).toBe('Prefiro não responder');
    expect(pick('Qual é a sua identidade de gênero?', options, false)).toBeUndefined();
    expect(pick('Você é uma pessoa com deficiência?', ['Sim', 'Não'])).toBeUndefined();
  });

  it('accepts the privacy terms of an application only when the user said so', () => {
    const terms = 'Li e aceito a política de privacidade';

    expect(consent(terms)).toBe('yes');
    expect(consent(terms, true, { ...PROFILE, acceptsPrivacyTerms: false })).toBeUndefined();
    expect(consent(terms, false)).toBeUndefined();
    expect(consent('Aceito a política de privacidade e receber marketing')).toBeUndefined();
  });
});

describe('withAnswer', () => {
  it('replaces the earlier answer to the same question', () => {
    const changed = withAnswer(PROFILE, { question: 'Aceita viajar?', answer: 'Não' });

    expect(changed.answers).toEqual([{ question: 'Aceita viajar?', answer: 'Não' }]);
  });
});
