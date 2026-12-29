/**
 * The text without case, accents, extra spaces or the marks that end a question.
 * @example plain(' Pretensão  Salarial?* ') // 'pretensao salarial'
 */
export function plain(text: string): string {
  const bare = text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  return bare
    .replace(/\s+/g, ' ')
    .replace(/[\s?*:.]+$/, '')
    .trim();
}

/**
 * Whether a text names a term as a whole word, so "Java" is not found in "JavaScript" nor "C" in "C#".
 * @example mentions('Há quantos anos você usa React.js?', 'React') // true
 */
export function mentions(text: string, term: string): boolean {
  const wanted = plain(term).replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
  return wanted !== '' && new RegExp(`(?<![a-z0-9])${wanted}(?![a-z0-9#+])`).test(plain(text));
}
