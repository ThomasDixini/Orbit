import { describe, expect, it } from 'vitest';
import { EMPTY_CONTACT } from './contact';
import { importAnswers } from './import-answers';
import { EMPTY_PROFILE } from './profile';

const FILE = {
  contact: {
    city: 'Lima',
    email: 'ana@example.com',
    phone: '+55 11 99999-0000',
    cpf: '000.000.000-00',
    address: { cep: '01000-000', state: 'SP' },
  },
  links: { linkedin: 'https://www.linkedin.com/in/ana-example', github: null },
  salaryExpectation: { currency: 'BRL', clt: 1, pj: 2, whenContractTypeIsUnknown: 3 },
  yearsOfExperience: { 'C#': 4 },
  customAnswers: [
    { question: 'Your location? / Sua localização?', answer: 'Lima' },
    { question: 'Gênero / Raça', answer: 'A / B' },
    { question: 'Sem resposta', answer: null },
  ],
};

describe('importAnswers', () => {
  it('reads the profile and gives each wording of a question its answer', () => {
    const profile = importAnswers(EMPTY_PROFILE, JSON.stringify(FILE));

    expect(profile).toEqual({
      ...EMPTY_PROFILE,
      city: 'Lima',
      salary: { clt: 1, pj: 2, unknownContract: 3 },
      yearsOfExperience: { 'C#': 4 },
      answers: [
        { question: 'Your location?', answer: 'Lima' },
        { question: 'Sua localização?', answer: 'Lima' },
        { question: 'Gênero / Raça', answer: 'A / B' },
      ],
      contact: {
        ...EMPTY_CONTACT,
        email: 'ana@example.com',
        phone: '+55 11 99999-0000',
        cpf: '000.000.000-00',
        cep: '01000-000',
        state: 'SP',
        linkedIn: 'https://www.linkedin.com/in/ana-example',
      },
    });
  });

  it('keeps the name and the consent, which the file does not have', () => {
    const contact = { ...EMPTY_CONTACT, name: 'Ana Souza' };
    const before = { ...EMPTY_PROFILE, contact, acceptsPrivacyTerms: true };

    const profile = importAnswers(before, JSON.stringify(FILE));

    expect([profile.contact.name, profile.acceptsPrivacyTerms]).toEqual(['Ana Souza', true]);
  });

  it('keeps what the profile had and the file does not say', () => {
    const before = {
      ...EMPTY_PROFILE,
      city: 'Cusco',
      answers: [{ question: 'X?', answer: 'Sim' }],
    };

    expect(importAnswers(before, '{"customAnswers":[]}')).toEqual({ ...before, salary: undefined });
  });

  it('refuses another file, naming what it expected', () => {
    expect(() => importAnswers(EMPTY_PROFILE, '{"a":1}')).toThrow('Expected a JSON file with');
  });
});
