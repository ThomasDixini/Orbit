const END_MARKS = ' ?*:.';

/**
 * The text without case, accents, extra spaces or the marks that end a question.
 * @example plain(' Pretensão  Salarial?* ') // 'pretensao salarial'
 */
export function plain(text: string): string {
  const bare = text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  return withoutEndMarks(bare.replace(/\s+/g, ' ')).trim();
}

/** Walks back from the end: a pattern for this retries at every mark, slow on a long run of them. */
function withoutEndMarks(text: string): string {
  let end = text.length;
  while (end > 0 && END_MARKS.includes(text.charAt(end - 1))) end -= 1;
  return text.slice(0, end);
}

/**
 * Whether a text names a term as a whole word, so "Java" is not found in "JavaScript" nor "C" in "C#".
 * @example mentions('Há quantos anos você usa React.js?', 'React') // true
 */
export function mentions(text: string, term: string): boolean {
  const wanted = plain(term).replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
  return wanted !== '' && new RegExp(`(?<![a-z0-9])${wanted}(?![a-z0-9#+])`).test(plain(text));
}
