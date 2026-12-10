import { postingFor } from './fake-job-postings-gateway';
import { marketSample, marketSince } from './postings';

describe('marketSince', () => {
  it('starts a 30-day period 29 days before today', () => {
    expect(marketSince('2026-12-09', 30)).toBe('2026-11-10');
  });

  it('crosses the turn of the year', () => {
    expect(marketSince('2027-01-05', 30)).toBe('2026-12-07');
  });

  it('starts a 1-day period today', () => {
    expect(marketSince('2026-12-09', 1)).toBe('2026-12-09');
  });
});

describe('marketSample', () => {
  const brazil = postingFor({ id: 'li-1', country: 'BR' });
  const abroad = postingFor({ id: 'gh-2', country: 'US' });

  it('keeps every posting for the whole market', () => {
    expect(marketSample([brazil, abroad], 'all')).toEqual([brazil, abroad]);
  });

  it('keeps the postings hiring in Brazil', () => {
    expect(marketSample([brazil, abroad], 'brazil')).toEqual([brazil]);
  });

  it('keeps the postings hiring abroad', () => {
    expect(marketSample([brazil, abroad], 'abroad')).toEqual([abroad]);
  });

  it('counts a job seen on two sites once, with the skills of both copies', () => {
    const onLinkedIn = postingFor({
      id: 'li-1',
      duplicateKey: 'acme|dev',
      requirements: [
        { name: 'C#', level: 'required' },
        { name: 'Azure', level: 'desired' },
      ],
    });
    const onCareers = postingFor({
      id: 'gh-1',
      duplicateKey: 'acme|dev',
      requirements: [
        { name: 'azure', level: 'required' },
        { name: 'Docker', level: 'desired' },
      ],
    });

    const [job] = marketSample([onLinkedIn, onCareers], 'all');

    expect(job.id).toBe('li-1');
    expect(job.requirements).toEqual([
      { name: 'C#', level: 'required' },
      { name: 'Azure', level: 'required' },
      { name: 'Docker', level: 'desired' },
    ]);
  });

  it('takes the salary and the seniority only a later copy states', () => {
    const salary = { min: 9000, max: 12000, currency: 'BRL', period: 'month' } as const;
    const bare = postingFor({ id: 'gh-1', duplicateKey: 'acme|dev', seniority: 'unspecified' });
    const detailed = postingFor({ id: 'li-1', duplicateKey: 'acme|dev', seniority: 'mid', salary });

    const [job] = marketSample([bare, detailed], 'all');

    expect(job.id).toBe('gh-1');
    expect(job.seniority).toBe('mid');
    expect(job.salary).toEqual(salary);
  });

  it('counts a skill one posting lists twice once, as required', () => {
    const posting = postingFor({
      id: 'li-1',
      requirements: [
        { name: 'SQL', level: 'desired' },
        { name: 'sql', level: 'required' },
      ],
    });

    expect(marketSample([posting], 'all')[0].requirements).toEqual([
      { name: 'SQL', level: 'required' },
    ]);
  });

  it('places a job seen on two sites by its first posting country', () => {
    const inBrazil = postingFor({ id: 'li-1', duplicateKey: 'acme|dev', country: 'BR' });
    const abroadCopy = postingFor({ id: 'gh-1', duplicateKey: 'acme|dev', country: 'US' });

    expect(marketSample([inBrazil, abroadCopy], 'abroad')).toEqual([]);
    expect(marketSample([inBrazil, abroadCopy], 'brazil').map((job) => job.id)).toEqual(['li-1']);
  });
});
