import { Contact, firstName, internationalPhone, lastName } from './contact';
import { Question } from './question';
import { plain } from './text';

// The question must begin with what it asks for, so "Do you have mobile experience?" is not taken for a phone.
const OPENING =
  '^(qual (e )?(o )?|what is |informe |digite )?(seu |sua |your )?(melhor |numero (de|do) |link (do|para o) |url (do|to) )?(seu )?(perfil (do|no) )?';
const SOMEONE_ELSE =
  /indic|refer|gestor|manager|emergenc|responsav|recrut|recruit|conheceu|\bhear\b|\bquem\b|\bwho\b|endereco/;

const asks = (term: string) => new RegExp(`${OPENING}(${term})(?![a-z])`);

const TYPED: readonly (readonly [RegExp, (contact: Contact) => string])[] = [
  [asks('primeiro nome|first name|given name'), ({ name }) => firstName(name)],
  [asks('sobrenome|ultimo nome|last name|surname|family name'), ({ name }) => lastName(name)],
  [/^(seu |your )?(nome( completo)?|(full |legal |full legal )?name)$/, ({ name }) => name],
  [asks('e-?mail'), ({ email }) => email],
  [
    asks('telefone|celular|whatsapp|phone|mobile (phone|number)'),
    ({ phone }) => internationalPhone(phone),
  ],
  [asks('cpf'), ({ cpf }) => cpf],
  [asks('cep|zip code|postal code'), ({ cep }) => cep],
  [asks('linkedin'), ({ linkedIn }) => linkedIn],
  [asks('github'), ({ gitHub }) => gitHub],
  [asks('portfolio|(personal )?website|site pessoal'), ({ portfolio }) => portfolio],
];

/**
 * What the user's contact says to a typed question, or undefined when it asks for something else or for the data of
 * another person.
 * @example contactAnswer({ ...question, label: 'Seu melhor email' }, contact) // 'ana@example.com'
 */
export function contactAnswer(question: Question, contact: Contact): string | undefined {
  if (question.namePart === 'given') return known(firstName(contact.name));
  if (question.namePart === 'family') return known(lastName(contact.name));
  const asked = plain(question.label);
  if (SOMEONE_ELSE.test(asked)) return undefined;
  const reader = TYPED.find(([pattern]) => pattern.test(asked))?.[1];
  return reader && known(reader(contact));
}

function known(value: string): string | undefined {
  return value === '' ? undefined : value;
}
