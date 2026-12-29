import { describe, expect, it } from 'vitest';
import { importAnswers } from './import-answers';
import { EMPTY_PROFILE } from './profile';

const FILE = {
  contact: { city: 'Lima' },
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
      city: 'Lima',
      salary: { clt: 1, pj: 2, unknownContract: 3 },
      yearsOfExperience: { 'C#': 4 },
      answers: [
        { question: 'Your location?', answer: 'Lima' },
        { question: 'Sua localização?', answer: 'Lima' },
        { question: 'Gênero / Raça', answer: 'A / B' },
      ],
    });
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
