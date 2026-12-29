const LINE = /^(.+?)\s*=\s*(\d+)$/;

/**
 * Reads one "skill = years" per line, leaving out lines written another way.
 * @example parseYears('C# = 4\nReact = 1') // { 'C#': 4, React: 1 }
 */
export function parseYears(written: string): Record<string, number> {
  const lines = written.split('\n').map((line) => LINE.exec(line.trim()));
  return Object.fromEntries(
    lines.flatMap((found) => (found === null ? [] : [[found[1], Number(found[2])]])),
  ) as Record<string, number>;
}

/**
 * Writes the years the way `parseYears` reads them.
 * @example writeYears({ 'C#': 4 }) // 'C# = 4'
 */
export function writeYears(years: Readonly<Record<string, number>>): string {
  return Object.entries(years)
    .map(([skill, amount]) => `${skill} = ${amount}`)
    .join('\n');
}
