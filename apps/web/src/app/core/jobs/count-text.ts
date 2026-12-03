/**
 * The key to translate for a count: the singular text for exactly one, the plural otherwise. The
 * dictionary holds both, so each language words its own singular ("1 vaga", "{count} vagas").
 * @example pluralKey(1, '1 job', '{count} jobs') // '1 job'
 */
export function pluralKey(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}

/**
 * The English text of a count with the number filled in, for a text a component builds in code.
 * @example countText(3, '1 job', '{count} jobs') // '3 jobs'
 */
export function countText(count: number, singular: string, plural: string): string {
  return pluralKey(count, singular, plural).replaceAll('{count}', String(count));
}
