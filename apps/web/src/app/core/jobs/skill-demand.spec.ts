import { buildJob } from './job-builder.testing';
import { JobRequirement } from './jobs';
import {
  missingSkills,
  skillCoverage,
  skillPairs,
  skillRanking,
  studyPriorities,
} from './skill-demand';

function required(name: string): JobRequirement {
  return { name, level: 'required' };
}

function desired(name: string): JobRequirement {
  return { name, level: 'desired' };
}

const JOBS = [
  buildJob({ id: 'a', requirements: [required('C#'), required('SQL'), desired('Docker')] }),
  buildJob({ id: 'b', requirements: [required(' c# '), desired('Docker'), desired('AWS')] }),
  buildJob({ id: 'c', requirements: [required('Kubernetes'), desired('sql')] }),
];
const OWNED: ReadonlySet<string> = new Set(['c#', 'sql']);

describe('skillRanking', () => {
  it('is empty for no jobs', () => {
    expect(skillRanking([], OWNED)).toEqual([]);
  });

  it('merges spellings under one key and keeps the first spelling', () => {
    const csharp = skillRanking(JOBS, OWNED).find((skill) => skill.key === 'c#');

    expect(csharp).toMatchObject({ name: 'C#', requiredIn: 2, desiredIn: 0, jobs: 2 });
  });

  it('counts the share of all jobs and the ownership', () => {
    const sql = skillRanking(JOBS, OWNED).find((skill) => skill.key === 'sql');

    expect(sql?.share).toBeCloseTo(2 / 3);
    expect(sql?.owned).toBe(true);
  });

  it('sorts by jobs, then required count, then name', () => {
    expect(skillRanking(JOBS, OWNED).map((skill) => skill.name)).toEqual([
      'C#',
      'SQL',
      'Docker',
      'Kubernetes',
      'AWS',
    ]);
  });

  it('counts a skill listed twice in one job once, as required when either says so', () => {
    const job = buildJob({ requirements: [desired('Go'), required('go')] });

    expect(skillRanking([job], new Set())[0]).toMatchObject({ requiredIn: 1, desiredIn: 0 });
  });
});

describe('missingSkills', () => {
  it('keeps the ranking order of the skills not owned', () => {
    expect(missingSkills(JOBS, OWNED).map((skill) => skill.name)).toEqual([
      'Docker',
      'Kubernetes',
      'AWS',
    ]);
  });
});

describe('studyPriorities', () => {
  it('weighs required twice as much as desired and sorts by weight then name', () => {
    const priorities = studyPriorities(JOBS, OWNED);

    expect(priorities.map((entry) => [entry.skill.name, entry.weight])).toEqual([
      ['Docker', 2],
      ['Kubernetes', 2],
      ['AWS', 1],
    ]);
  });

  it('is empty when every skill is owned', () => {
    expect(studyPriorities(JOBS, new Set(['c#', 'sql', 'docker', 'aws', 'kubernetes']))).toEqual(
      [],
    );
  });
});

describe('skillPairs', () => {
  it('is empty for no jobs', () => {
    expect(skillPairs([])).toEqual([]);
  });

  it('counts skills seen together, with names in alphabetical order', () => {
    const pairs = skillPairs(JOBS);

    expect(pairs[0]).toEqual({ first: 'C#', second: 'Docker', count: 2 });
  });

  it('sorts equal counts by names', () => {
    const names = skillPairs(JOBS).map((pair) => `${pair.first}+${pair.second}`);

    expect(names.slice(0, 3)).toEqual(['C#+Docker', 'AWS+C#', 'AWS+Docker']);
  });

  it('ignores a job with a single skill', () => {
    expect(skillPairs([buildJob({ requirements: [required('Go')] })])).toEqual([]);
  });
});

describe('skillCoverage', () => {
  it('is all zeros for no jobs', () => {
    expect(skillCoverage([], OWNED)).toEqual({
      average: 0,
      fullyMet: 0,
      considered: 0,
      distinctSkills: 0,
      ownedDistinct: 0,
    });
  });

  it('averages the met share and counts fully met jobs', () => {
    const coverage = skillCoverage(JOBS, OWNED);

    expect(coverage.average).toBeCloseTo((1 + 1 + 0) / 3);
    expect(coverage.fullyMet).toBe(2);
    expect(coverage.considered).toBe(3);
  });

  it('counts a job without required skills as fully met', () => {
    const job = buildJob({ requirements: [desired('Go')] });

    expect(skillCoverage([job], new Set()).average).toBe(1);
  });

  it('counts distinct and owned distinct skills', () => {
    const coverage = skillCoverage(JOBS, OWNED);

    expect(coverage.distinctSkills).toBe(5);
    expect(coverage.ownedDistinct).toBe(2);
  });
});
