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
});
