import { describe, expect, it } from 'vitest';
import { brazilOption, cityOption, foundOption } from './places';

describe('cityOption', () => {
  it.each([
    [['Campinas do Sul - RS', 'Campinas - SP'], 'Campinas - SP'],
    [['Campinas, Goias, Brazil', 'Campinas, Sao Paulo, Brazil'], 'Campinas, Sao Paulo, Brazil'],
    [
      ['Campinas, São Paulo, BRA', 'Campinas, São José, Santa Catarina, BRA'],
      'Campinas, São Paulo, BRA',
    ],
    [['Campinas (GO)', 'Campinas (SP)'], 'Campinas (SP)'],
  ])('finds the city of the user in %j', (options, expected) => {
    expect(cityOption(options, 'Campinas', 'SP')).toBe(expected);
  });

  it('does not choose between cities of the same name without the state', () => {
    expect(cityOption(['Campinas - GO', 'Campinas - SP'], 'Campinas', '')).toBeUndefined();
  });

  it('finds nothing without a city', () => {
    expect(cityOption(['Campinas - SP'], '', 'SP')).toBeUndefined();
  });
});

describe('foundOption', () => {
  it('takes the same words before a city of that name', () => {
    expect(foundOption(['Lima, Ohio', 'Lima, Peru'], 'Lima, Peru')).toBe('Lima, Peru');
  });
});

describe('brazilOption', () => {
  it.each([['Brasil (BR)'], ['Brazil +55'], ['Brazil']])('finds "%s"', (option) => {
    expect(brazilOption(['Belize', option])).toBe(option);
  });

  it('does not take a Brazilian for Brazil', () => {
    expect(brazilOption(['Brazilian Portuguese'])).toBeUndefined();
  });
});
