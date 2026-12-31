import { contactAnswer } from './contact-answers';
import { livesInBrazil } from './contact';
import { brazilOption, cityOption } from './places';
import { Profile, SalaryExpectation, SavedAnswer } from './profile';
import { Question } from './question';
import { mentions, plain } from './text';

/** What sets the picked options apart in the answer to a question that takes several. */
export const SEVERAL = ';';

const YES = ['sim', 'yes'];
const NO = ['nao', 'no'];
const YEARS = /quantos anos|anos de experiencia|how many years|years of (\w+ )*experience/;
const JOINED = /,|\/| e | and | ou | or /g;
const SALARY =
  /(pretensao|expectativa) salarial|(salary|compensation) expectation|(expected|desired) salary/;
// Another currency or period would turn the saved monthly amount in reais into a wrong claim.
const OTHER_PAY = /usd|dolar|dollar|eur|gbp|por hora|hourly|per hour|anual|annual|per year/;
const CITY =
  /^(what is your (current )?(location|city)|(qual )?(e )?(a )?sua (localizacao|cidade)( atual)?|cidade|city|((your|current) )?location|(localizacao|location) \((cidade|city)\))$/;
const COUNTRY = /^(pais|country)( (de (origem|residencia)|of residence))?$/;
const PRIVACY = /privac|lgpd|dados pessoais|personal (data|information)/;
// Ticks for something besides this application are the user's to give.
const OTHER_USE =
  /marketing|newsletter|novas (vagas|oportunidades)|(future|other|new) (jobs|roles|opportunities)/;
const PERSONAL =
  /genero|gender|orientacao sexual|sexual orientation|raca|etnia|race|ethnic|pronom|pronoun|deficiencia|disabilit|veteran/;
const DECLINE =
  /^(prefiro nao|prefer not|nao (quero|desejo)|decline|i (do not|don.?t) (want|wish))/;

/**
 * The answer the user would give, or undefined when neither what they saved nor their profile settles it.
 * It never guesses: an unknown question is for the user to answer once.
 * @example answerFor({ ...question, label: 'Há quantos anos você usa C#?' }, profile) // '4'
 */
export function answerFor(question: Question, profile: Profile): string | undefined {
  const saved = savedAnswer(question.label, profile.answers);
  const fitted = saved === undefined ? undefined : fit(saved, question);
  if (fitted !== undefined) return fitted;
  if (question.current !== '') return question.current;
  const derived = derivedAnswer(question, profile);
  return derived === undefined ? undefined : fit(derived, question);
}

function savedAnswer(label: string, answers: readonly SavedAnswer[]): string | undefined {
  return answers.find((saved) => plain(saved.question) === plain(label))?.answer;
}

function derivedAnswer(question: Question, profile: Profile): string | undefined {
  const asked = plain(question.label);
  if (question.kind === 'checkbox') return consent(question, asked, profile);
  if (question.kind === 'search') return CITY.test(asked) ? homeOf(profile) : undefined;
  if (question.kind !== 'text') return derivedOption(question, asked, profile);
  if (YEARS.test(asked)) return yearsWith(asked, profile.yearsOfExperience);
  if (SALARY.test(asked)) return expectedPay(asked, profile.salary);
  if (CITY.test(asked) && profile.city !== '') return profile.city;
  return contactAnswer(question, profile.contact);
}

/** The option the profile settles; to a required question about who the user is, only not to answer it. */
function derivedOption(question: Question, asked: string, profile: Profile): string | undefined {
  const { options, required } = question;
  if (CITY.test(asked)) return cityOption(options, profile.city, profile.contact.state);
  if (COUNTRY.test(asked) && livesInBrazil(profile.contact)) return brazilOption(options);
  if (!required || !PERSONAL.test(asked)) return undefined;
  return options.find((option) => DECLINE.test(plain(option)));
}

/** The city with its state, which tells it from the others of the same name. */
function homeOf({ city, contact }: Profile): string | undefined {
  return city === '' ? undefined : [city, contact.state].filter(Boolean).join(', ');
}

function consent(question: Question, asked: string, profile: Profile): string | undefined {
  const asksIt = question.required && PRIVACY.test(asked) && !OTHER_USE.test(asked);
  return asksIt && profile.acceptsPrivacyTerms ? 'yes' : undefined;
}

/**
 * The fewest years among the skills a question names, so the answer never claims more than is true. When it joins
 * more things than the profile knows ("React e Kafka"), the user answers: the known one says nothing of the other.
 */
function yearsWith(
  asked: string,
  yearsOfExperience: Profile['yearsOfExperience'],
): string | undefined {
  const years = Object.entries(yearsOfExperience)
    .filter(([skill]) => mentions(asked, skill))
    .map(([, amount]) => amount);
  const joined = asked.match(JOINED)?.length ?? 0;
  return years.length <= joined ? undefined : String(Math.min(...years));
}

function expectedPay(asked: string, salary?: SalaryExpectation): string | undefined {
  if (salary === undefined || OTHER_PAY.test(asked)) return undefined;
  const [clt, pj] = [mentions(asked, 'clt'), mentions(asked, 'pj')];
  if (clt === pj) return String(salary.unknownContract);
  return String(clt ? salary.clt : salary.pj);
}

function fit(answer: string, question: Question): string | undefined {
  if (question.kind === 'text' || question.kind === 'search') return answer;
  if (question.kind === 'checkbox') return isYes(answer) ? 'yes' : undefined;
  if (question.kind === 'choices') return fitEach(answer, question.options);
  return optionLike(answer, question.options);
}

/** The options an answer such as "Inglês; Espanhol" names, or undefined when one of them is not in the list. */
function fitEach(answer: string, options: readonly string[]): string | undefined {
  const picked = answer.split(SEVERAL).map((part) => optionLike(part, options));
  return picked.includes(undefined) ? undefined : picked.join(`${SEVERAL} `);
}

function optionLike(answer: string, options: readonly string[]): string | undefined {
  const same = options.find((option) => plain(option) === plain(answer));
  return same ?? options.find((option) => agree(option, answer));
}

function agree(option: string, answer: string): boolean {
  const word = plain(option);
  return (YES.includes(word) && isYes(answer)) || (NO.includes(word) && startsWith(answer, NO));
}

function isYes(answer: string): boolean {
  return startsWith(answer, YES);
}

function startsWith(answer: string, words: readonly string[]): boolean {
  return words.includes(plain(answer).split(/[\s,.;]/)[0]);
}
