import { describe, expect, it } from 'vitest';
import { mentions, plain } from './text';

describe('plain', () => {
  it('drops case, accents, extra spaces and the marks at the end', () => {
    expect(plain(' Pretensão  Salarial (CLT)?* ')).toBe('pretensao salarial (clt)');
  });
});

describe('mentions', () => {
  it.each([
    ['usa React.js no trabalho', 'React', true],
    ['usa JavaScript', 'Java', false],
    ['usa C# no trabalho', 'C', false],
    ['usa C# no trabalho', 'C#', true],
    ['usa ASP.NET Core', '.NET', false],
    ['usa .NET Core', '.NET', true],
    ['anything', '', false],
  ])('in "%s", %s: %s', (text, term, expected) => {
    expect(mentions(text, term)).toBe(expected);
  });
});
