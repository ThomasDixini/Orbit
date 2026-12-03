import { JobRequirement } from './jobs';
import { canAddRequirement, isAcceptableLink } from './job-form-rules';

const LISTED: readonly JobRequirement[] = [{ name: 'C#', level: 'required' }];

describe('canAddRequirement', () => {
  it('accepts a new skill', () => {
    expect(canAddRequirement(LISTED, 'SQL')).toBe(true);
  });

  it('refuses a blank name', () => {
    expect(canAddRequirement(LISTED, '   ')).toBe(false);
  });

  it('refuses a skill already listed, whatever its case or spacing', () => {
    expect(canAddRequirement(LISTED, '  c# ')).toBe(false);
  });

  it('refuses a name over 40 characters', () => {
    expect(canAddRequirement([], 'a'.repeat(41))).toBe(false);
  });

  it('accepts a name of exactly 40 characters', () => {
    expect(canAddRequirement([], 'a'.repeat(40))).toBe(true);
  });

  it('refuses a thirty-first skill', () => {
    const full = Array.from({ length: 30 }, (_, index) => ({
      name: `skill ${index}`,
      level: 'desired' as const,
    }));

    expect(canAddRequirement(full, 'one more')).toBe(false);
  });
});

describe('isAcceptableLink', () => {
  it('accepts an empty link', () => {
    expect(isAcceptableLink('  ')).toBe(true);
  });

  it('accepts an http or https address', () => {
    expect(isAcceptableLink('https://acme.test/jobs/1')).toBe(true);
  });

  it('refuses text that is not a web address', () => {
    expect([isAcceptableLink('acme.test'), isAcceptableLink('ftp://acme.test')]).toEqual([
      false,
      false,
    ]);
  });

  it('refuses a link over 500 characters', () => {
    expect(isAcceptableLink(`https://acme.test/${'a'.repeat(500)}`)).toBe(false);
  });
});
