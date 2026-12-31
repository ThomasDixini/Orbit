import { Contact, EMPTY_CONTACT } from './contact';

/** An answer the user gave once, used whenever the same question shows up. */
export interface SavedAnswer {
  readonly question: string;
  readonly answer: string;
}

/** The monthly pay the user asks for, in reais, by kind of contract. */
export interface SalaryExpectation {
  readonly clt: number;
  readonly pj: number;
  readonly unknownContract: number;
}

/** What the user says about themself in every application. */
export interface Profile {
  readonly city: string;
  readonly salary?: SalaryExpectation;
  readonly yearsOfExperience: Readonly<Record<string, number>>;
  readonly answers: readonly SavedAnswer[];
  readonly contact: Contact;
  /** The user agrees to the privacy terms a company asks every candidate to accept. */
  readonly acceptsPrivacyTerms: boolean;
}

/** A resume PDF kept in the extension. */
export interface Resume {
  readonly fileName: string;
  readonly base64: string;
}

/** What the user picks before a run: a name and the resume that goes with that kind of job. */
export interface Preset {
  readonly id: string;
  readonly name: string;
  readonly resume: Resume;
}

export const EMPTY_PROFILE: Profile = {
  city: '',
  yearsOfExperience: {},
  answers: [],
  contact: EMPTY_CONTACT,
  acceptsPrivacyTerms: false,
};

/**
 * Keeps an answer, in place of an earlier one to the same question.
 * @example withAnswer(EMPTY_PROFILE, { question: 'Aceita PJ?', answer: 'Sim' }).answers.length // 1
 */
export function withAnswer(profile: Profile, saved: SavedAnswer): Profile {
  const others = profile.answers.filter((answer) => answer.question !== saved.question);
  return { ...profile, answers: [...others, saved] };
}
