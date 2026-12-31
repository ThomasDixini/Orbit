/** How a company reaches the user, as its own application form asks for it. LinkedIn fills these in by itself. */
export interface Contact {
  readonly name: string;
  readonly email: string;
  readonly phone: string;
  readonly cpf: string;
  readonly cep: string;
  /** The state the user lives in, in full or as its two letters. */
  readonly state: string;
  readonly linkedIn: string;
  readonly gitHub: string;
  readonly portfolio: string;
}

export const EMPTY_CONTACT: Contact = {
  name: '',
  email: '',
  phone: '',
  cpf: '',
  cep: '',
  state: '',
  linkedIn: '',
  gitHub: '',
  portfolio: '',
};

const BRAZIL = '+55';

/** Whether the user filled in what every company asks for. */
export function isReachable({ name, email, phone }: Contact): boolean {
  return [name, email, phone].every((value) => value.trim() !== '');
}

/**
 * The phone with its country, which every form understands. Without one it is a Brazilian number.
 * @example internationalPhone('(11) 99999-0000') // '+5511999990000'
 */
export function internationalPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits === '') return '';
  const hasCountry = phone.trim().startsWith('+') || digits.length > 11;
  return hasCountry ? `+${digits}` : BRAZIL + digits;
}

/** Whether the phone is a Brazilian one, which says the country the user lives in. */
export function livesInBrazil({ phone }: Contact): boolean {
  return internationalPhone(phone).startsWith(BRAZIL);
}

/** @example firstName('Ana Souza Lima') // 'Ana' */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0];
}

/** @example lastName('Ana Souza Lima') // 'Souza Lima' */
export function lastName(name: string): string {
  return name.trim().split(/\s+/).slice(1).join(' ');
}
