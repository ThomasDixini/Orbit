import { mentions, plain } from './text';

const STATES: Readonly<Record<string, string>> = {
  AC: 'Acre',
  AL: 'Alagoas',
  AP: 'Amapá',
  AM: 'Amazonas',
  BA: 'Bahia',
  CE: 'Ceará',
  DF: 'Distrito Federal',
  ES: 'Espírito Santo',
  GO: 'Goiás',
  MA: 'Maranhão',
  MT: 'Mato Grosso',
  MS: 'Mato Grosso do Sul',
  MG: 'Minas Gerais',
  PA: 'Pará',
  PB: 'Paraíba',
  PR: 'Paraná',
  PE: 'Pernambuco',
  PI: 'Piauí',
  RJ: 'Rio de Janeiro',
  RN: 'Rio Grande do Norte',
  RS: 'Rio Grande do Sul',
  RO: 'Rondônia',
  RR: 'Roraima',
  SC: 'Santa Catarina',
  SP: 'São Paulo',
  SE: 'Sergipe',
  TO: 'Tocantins',
};

/**
 * The option of a list of places that is the user's city. Cities of several states share a name, so more than one
 * match needs the state to settle it.
 * @example cityOption(['Campinas, Goias, Brazil', 'Campinas, Sao Paulo, Brazil'], 'Campinas', 'SP')
 */
export function cityOption(
  options: readonly string[],
  city: string,
  state: string,
): string | undefined {
  const wanted = plain(city.split(/,| - /)[0]);
  if (wanted === '') return undefined;
  const sameName = options.filter((option) => plain(option.split(/,| - |\(|\//)[0]) === wanted);
  if (sameName.length <= 1) return sameName[0];
  return sameName.find((option) => namesOf(state).some((name) => mentions(option, name)));
}

/**
 * The option a search found that is the answer: the user's city and state, or the same words.
 * @example foundOption(['Lima, Ohio', 'Lima, Peru'], 'Lima, Peru') // 'Lima, Peru'
 */
export function foundOption(options: readonly string[], answer: string): string | undefined {
  const same = options.find((option) => plain(option) === plain(answer));
  const [city, ...state] = answer.split(',');
  return same ?? cityOption(options, city, state.at(-1) ?? '');
}

/**
 * The option that stands for Brazil, however the list writes it.
 * @example brazilOption(['Belize', 'Brazil +55']) // 'Brazil +55'
 */
export function brazilOption(options: readonly string[]): string | undefined {
  return options.find((option) => /^bra[sz]il(?![a-z])/.test(plain(option)));
}

/** A state by both its names, so either way of writing it finds the other. */
function namesOf(state: string): string[] {
  const pair = Object.entries(STATES).find((names) =>
    names.some((name) => plain(name) === plain(state)),
  );
  return pair ?? [];
}
