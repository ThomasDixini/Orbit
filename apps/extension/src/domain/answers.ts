import { Profile, SalaryExpectation, SavedAnswer } from './profile';
import { Question } from './question';
import { mentions, plain } from './text';

const YES = ['sim', 'yes'];
const NO = ['nao', 'no'];
const YEARS = /quantos anos|anos de experiencia|how many years|years of (\w+ )*experience/;
const JOINED = /,|\/| e | and | ou | or /g;
const SALARY =
  /(pretensao|expectativa) salarial|(salary|compensation) expectation|(expected|desired) salary/;
// Another currency or period would turn the saved monthly amount in reais into a wrong claim.
const OTHER_PAY = /usd|dolar|dollar|eur|gbp|por hora|hourly|per hour|anual|annual|per year/;
const CITY =
  /^(what is your (current )?(location|city)|(qual )?(e )?(a )?sua (localizacao|cidade)( atual)?|cidade|city|location)$/;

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
  if (question.kind !== 'text') return undefined;
  if (YEARS.test(asked)) return yearsWith(asked, profile.yearsOfExperience);
  if (SALARY.test(asked)) return expectedPay(asked, profile.salary);
  return CITY.test(asked) && profile.city !== '' ? profile.city : undefined;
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
  if (question.kind === 'text') return answer;
  if (question.kind === 'checkbox') return isYes(answer) ? 'yes' : undefined;
  const same = question.options.find((option) => plain(option) === plain(answer));
  return same ?? question.options.find((option) => agree(option, answer));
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
