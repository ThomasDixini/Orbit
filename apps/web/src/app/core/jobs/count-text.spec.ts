import { countText, pluralKey } from './count-text';

describe('pluralKey', () => {
  it('picks the singular for one', () => {
    expect(pluralKey(1, '1 job', '{count} jobs')).toBe('1 job');
  });

  it('picks the plural for zero', () => {
    expect(pluralKey(0, '1 job', '{count} jobs')).toBe('{count} jobs');
  });

  it('picks the plural for many', () => {
    expect(pluralKey(5, '1 job', '{count} jobs')).toBe('{count} jobs');
  });
});

describe('countText', () => {
  it('keeps the singular text for one', () => {
    expect(countText(1, '1 job', '{count} jobs')).toBe('1 job');
  });

  it('fills the number into the plural', () => {
    expect(countText(3, '1 job', '{count} jobs')).toBe('3 jobs');
  });

  it('fills zero into the plural', () => {
    expect(countText(0, '1 job', '{count} jobs')).toBe('0 jobs');
  });
});
