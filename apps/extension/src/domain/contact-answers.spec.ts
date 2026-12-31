import { describe, expect, it } from 'vitest';
import { PROFILE, question } from '../testing/fakes';
import { contactAnswer } from './contact-answers';
import { EMPTY_CONTACT, internationalPhone, isReachable, lastName, livesInBrazil } from './contact';

const ask = (label: string) => contactAnswer(question({ label }), PROFILE.contact);

describe('contactAnswer', () => {
  it.each([
    ['Nome completo *', 'Ana Souza Lima'],
    ['Full name', 'Ana Souza Lima'],
    ['First Name', 'Ana'],
    ['Sobrenome', 'Souza Lima'],
    ['Seu melhor email', 'ana@example.com'],
    ['Qual o seu e-mail?', 'ana@example.com'],
    ['Celular com DDD', '+5511999990000'],
    ['Phone number', '+5511999990000'],
    ['CPF ', '000.000.000-00'],
    ['Linkedin', 'https://www.linkedin.com/in/ana-example'],
    ['Link do seu perfil do LinkedIn', 'https://www.linkedin.com/in/ana-example'],
    ['LinkedIn URL', 'https://www.linkedin.com/in/ana-example'],
    ['GitHub', 'https://github.com/ana-example'],
  ])('answers "%s" with %s', (label, expected) => {
    expect(ask(label)).toBe(expected);
  });

  it.each([
    'E-mail de quem te indicou',
    'Name of the person who referred you',
    'Nome da empresa atual',
    'Do you have experience with mobile phones?',
    'Telefone de emergência',
    'Email do gestor atual',
  ])('does not take "%s" for the contact of the user', (label) => {
    expect(ask(label)).toBeUndefined();
  });

  it('knows the part of the name from the field when its label only says name', () => {
    const asked = question({ label: 'Nome', namePart: 'given' });

    expect(contactAnswer(asked, PROFILE.contact)).toBe('Ana');
    expect(contactAnswer({ ...asked, namePart: 'family' }, PROFILE.contact)).toBe('Souza Lima');
  });

  it('leaves the question open when the user did not fill in the contact', () => {
    expect(contactAnswer(question({ label: 'CPF' }), EMPTY_CONTACT)).toBeUndefined();
    expect(ask('Portfolio')).toBeUndefined();
  });
});

describe('contact', () => {
  it.each([
    ['(11) 99999-0000', '+5511999990000'],
    ['55 11 99999-0000', '+5511999990000'],
    ['+351 912 345 678', '+351912345678'],
    ['', ''],
  ])('writes the phone "%s" as %s', (phone, expected) => {
    expect(internationalPhone(phone)).toBe(expected);
  });

  it('tells the country of the user by their phone', () => {
    expect(livesInBrazil(PROFILE.contact)).toBe(true);
    expect(livesInBrazil({ ...EMPTY_CONTACT, phone: '+351 912 345 678' })).toBe(false);
  });

  it('is reachable with a name, an e-mail and a phone', () => {
    expect([isReachable(PROFILE.contact), isReachable(EMPTY_CONTACT)]).toEqual([true, false]);
  });

  it('has no last name in a single one', () => {
    expect(lastName('Ana')).toBe('');
  });
});
