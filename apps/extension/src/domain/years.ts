/**
 * Reads one "skill = years" per line, leaving out lines written another way.
 * @example parseYears('C# = 4\nReact = 1') // { 'C#': 4, React: 1 }
 */
export function parseYears(written: string): Record<string, number> {
  return Object.fromEntries(written.split('\n').flatMap(yearsOfLine));
}

function yearsOfLine(line: string): [string, number][] {
  const mark = line.lastIndexOf('=');
  const skill = line.slice(0, Math.max(mark, 0)).trim();
  const amount = line.slice(mark + 1).trim();
  return skill !== '' && /^\d+$/.test(amount) ? [[skill, Number(amount)]] : [];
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
