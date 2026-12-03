import { buildJob } from './job-builder.testing';
import { JobRequirement } from './jobs';
import { TOP_PAIRS, TOP_PRIORITIES, buildSkillsView } from './skills-view';

const required = (name: string): JobRequirement => ({ name, level: 'required' });

const JOBS = [
  buildJob({ id: 'a', requirements: [required('C#'), required('SQL'), required('Docker')] }),
  buildJob({ id: 'b', requirements: [required('C#'), required('Docker')] }),
];

function skillNames(count: number): readonly JobRequirement[] {
  return Array.from({ length: count }, (_, index) => required(`Skill ${index}`));
}

describe('buildSkillsView', () => {
  it('computes the coverage over the given jobs', () => {
    const view = buildSkillsView(JOBS, new Set(['c#']));

    expect(view.coverage).toMatchObject({ considered: 2, distinctSkills: 3, ownedDistinct: 1 });
  });

  it('ranks every skill', () => {
    const view = buildSkillsView(JOBS, new Set());

    expect(view.ranking.map((skill) => skill.name)).toEqual(['C#', 'Docker', 'SQL']);
  });

  it('lists the missing skills as priorities with the first as the biggest gap', () => {
    const view = buildSkillsView(JOBS, new Set(['c#']));

    expect(view.priorities.map((priority) => priority.skill.name)).toEqual(['Docker', 'SQL']);
    expect(view.biggestGap).toBe(view.priorities[0]);
  });

  it('has no biggest gap when nothing is missing', () => {
    const view = buildSkillsView(JOBS, new Set(['c#', 'sql', 'docker']));

    expect(view.priorities).toEqual([]);
    expect(view.biggestGap).toBeUndefined();
  });

  it('lists the skills that go together', () => {
    const view = buildSkillsView(JOBS, new Set());

    expect(view.pairs[0]).toEqual({ first: 'C#', second: 'Docker', count: 2 });
  });

  it('limits priorities and pairs to five', () => {
    const view = buildSkillsView([buildJob({ requirements: skillNames(8) })], new Set());

    expect(view.priorities).toHaveLength(TOP_PRIORITIES);
    expect(view.pairs).toHaveLength(TOP_PAIRS);
    expect(view.ranking).toHaveLength(8);
  });

  it('is empty for no jobs', () => {
    const view = buildSkillsView([], new Set());

    expect(view.coverage.considered).toBe(0);
    expect(view.ranking).toEqual([]);
    expect(view.biggestGap).toBeUndefined();
  });
});
