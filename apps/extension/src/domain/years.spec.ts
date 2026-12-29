import { describe, expect, it } from 'vitest';
import { parseYears, writeYears } from './years';

describe('years of experience', () => {
  it('reads back what it writes', () => {
    const years = { 'C#': 4, 'ASP.NET Core': 2 };

    expect(parseYears(writeYears(years))).toEqual(years);
  });

  it('leaves out a line it does not understand', () => {
    expect(parseYears('React = 1\nmuito Java')).toEqual({ React: 1 });
  });

  it.each(['= 3', 'Java =', 'Java = 2 anos', '7', ''])('leaves out "%s"', (line) => {
    expect(parseYears(line)).toEqual({});
  });

  it('takes the last "=" as the mark, whatever the spaces', () => {
    expect(parseYears('  a = b=3 ')).toEqual({ 'a = b': 3 });
  });
});
