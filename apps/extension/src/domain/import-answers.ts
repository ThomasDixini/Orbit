import { Contact } from './contact';
import { Profile, SalaryExpectation, SavedAnswer, withAnswer } from './profile';

/** The parts used here of `application-answers.json`, the file the job agents keep. */
interface AnswersFile {
  readonly contact?: {
    readonly city?: string;
    readonly email?: string;
    readonly phone?: string;
    readonly cpf?: string;
    readonly address?: { readonly cep?: string; readonly state?: string };
  };
  readonly links?: {
    readonly linkedin?: string;
    readonly github?: string;
    readonly portfolio?: string;
  };
  readonly salaryExpectation?: {
    readonly clt: number;
    readonly pj: number;
    readonly whenContractTypeIsUnknown: number;
  };
  readonly yearsOfExperience?: Readonly<Record<string, number>>;
  readonly customAnswers: readonly SavedAnswer[];
}

/**
 * Adds to a profile what the job agents' answers file says, which wins over what the profile had.
 * @example importAnswers(profile, '{"customAnswers":[{"question":"Aceita PJ?","answer":"Sim"}]}')
 */
export function importAnswers(profile: Profile, written: string): Profile {
  const file = parse(written);
  const answers = file.customAnswers.filter(isAnswered).flatMap(onePerQuestion);
  const known: Profile = {
    ...profile,
    city: file.contact?.city ?? profile.city,
    salary: salaryOf(file) ?? profile.salary,
    yearsOfExperience: { ...profile.yearsOfExperience, ...file.yearsOfExperience },
    contact: contactOf(file, profile.contact),
  };
  return answers.reduce((filled, saved) => withAnswer(filled, saved), known);
}

function parse(written: string): AnswersFile {
  const file = JSON.parse(written) as Partial<AnswersFile> | null;
  if (Array.isArray(file?.customAnswers)) return file as AnswersFile;
  throw new Error(
    `Expected a JSON file with a "customAnswers" list, received "${written.slice(0, 40)}"`,
  );
}

function salaryOf(file: AnswersFile): SalaryExpectation | undefined {
  const pay = file.salaryExpectation;
  return pay && { clt: pay.clt, pj: pay.pj, unknownContract: pay.whenContractTypeIsUnknown };
}

function contactOf({ contact, links }: AnswersFile, before: Contact): Contact {
  return {
    name: before.name,
    email: contact?.email ?? before.email,
    phone: contact?.phone ?? before.phone,
    cpf: contact?.cpf ?? before.cpf,
    cep: contact?.address?.cep ?? before.cep,
    state: contact?.address?.state ?? before.state,
    linkedIn: links?.linkedin ?? before.linkedIn,
    gitHub: links?.github ?? before.gitHub,
    portfolio: links?.portfolio ?? before.portfolio,
  };
}

function isAnswered(saved: SavedAnswer): boolean {
  return typeof saved.question === 'string' && typeof saved.answer === 'string';
}

/**
 * The agents write the wordings of one question in one entry, apart by " / ". An answer with the same mark
 * answers several questions at once and stays whole: nothing says which part goes with which question.
 */
function onePerQuestion({ question, answer }: SavedAnswer): SavedAnswer[] {
  if (answer.includes(' / ') || question.includes('(')) return [{ question, answer }];
  return question.split(' / ').map((wording) => ({ question: wording.trim(), answer }));
}
