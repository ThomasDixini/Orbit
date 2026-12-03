import { SOURCES, STATUSES, skillKey } from './jobs';

describe('skillKey', () => {
  it('trims, collapses inner whitespace and lower-cases', () => {
    expect(skillKey('  Node   JS ')).toBe('node js');
  });

  it('treats C# and " c# " as the same skill', () => {
    expect(skillKey('C#')).toBe(skillKey(' c# '));
  });
});

describe('board order', () => {
  it('lists statuses from saved to rejected', () => {
    expect(STATUSES).toEqual(['saved', 'applied', 'inReview', 'interview', 'offer', 'rejected']);
  });

  it('lists every source once', () => {
    expect(new Set(SOURCES).size).toBe(7);
  });
});
