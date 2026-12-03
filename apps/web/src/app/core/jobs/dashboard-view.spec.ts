import { JobRequirement } from './jobs';
import {
  DASHBOARD_MISSING_LIMIT,
  DASHBOARD_MOVES_LIMIT,
  DASHBOARD_SKILLS_LIMIT,
  buildDashboardView,
  companyInitial,
  dayAndMonthLabel,
  toPercent,
} from './dashboard-view';
import { buildJob, walk } from './job-builder.testing';

function requirements(...names: readonly string[]): readonly JobRequirement[] {
  return names.map((name) => ({ name, level: 'required' }));
}

describe('toPercent', () => {
  it('rounds a share to a whole percentage', () => {
    expect(toPercent(0.256)).toBe(26);
  });
});

describe('companyInitial', () => {
  it('is the upper-case first letter', () => {
    expect(companyInitial(' acme')).toBe('A');
  });

  it('is empty for a blank name', () => {
    expect(companyInitial('  ')).toBe('');
  });
});

describe('dayAndMonthLabel', () => {
  it('names the month in full with the day', () => {
    expect(dayAndMonthLabel('2026-11-01', 'en-US')).toBe('November 1');
  });

  it('follows the locale', () => {
    expect(dayAndMonthLabel('2026-11-01', 'pt-BR')).toContain('novembro');
  });
});

describe('buildDashboardView', () => {
  it('summarises the jobs', () => {
    const jobs = [buildJob({ changes: walk('saved', 'applied') })];

    expect(buildDashboardView(jobs, new Set()).summary.applied).toBe(1);
  });

  it('labels the funnel steps with percentages of the applied jobs', () => {
    const jobs = [
      buildJob({ id: 'a', changes: walk('applied', 'interview') }),
      buildJob({ id: 'b', changes: walk('applied') }),
    ];

    expect(buildDashboardView(jobs, new Set()).funnel).toEqual([
      { step: 'applied', label: 'Sent', count: 2, percent: 100 },
      { step: 'responded', label: 'Responded', count: 1, percent: 50 },
      { step: 'interview', label: 'Reached interview', count: 1, percent: 50 },
      { step: 'offer', label: 'Offer', count: 0, percent: 0 },
    ]);
  });

  it('names the best responding source with its rate', () => {
    const jobs = [
      buildJob({ id: 'a', source: 'gupy', changes: walk('applied', 'inReview') }),
      buildJob({ id: 'b', source: 'indeed', changes: walk('applied') }),
    ];

    expect(buildDashboardView(jobs, new Set()).bestSource).toEqual({
      source: 'gupy',
      percent: 100,
    });
  });

  it('has no best source while nobody answered', () => {
    const jobs = [buildJob({ source: 'gupy', changes: walk('applied') })];

    expect(buildDashboardView(jobs, new Set()).bestSource).toBeUndefined();
  });

  it('has no best source before anything was applied to', () => {
    expect(buildDashboardView([buildJob()], new Set()).bestSource).toBeUndefined();
  });

  it('limits the skill bars to the most requested ones', () => {
    const names = Array.from({ length: 12 }, (_, index) => `Skill ${index}`);
    const jobs = [buildJob({ requirements: requirements(...names) })];

    expect(buildDashboardView(jobs, new Set()).skills).toHaveLength(DASHBOARD_SKILLS_LIMIT);
  });

  it('marks the owned skills with their share of the jobs', () => {
    const jobs = [
      buildJob({ id: 'a', requirements: requirements('C#', 'Go') }),
      buildJob({ id: 'b', requirements: requirements('C#') }),
    ];

    expect(buildDashboardView(jobs, new Set(['c#'])).skills).toEqual([
      { key: 'c#', name: 'C#', percent: 100, owned: true },
      { key: 'go', name: 'Go', percent: 50, owned: false },
    ]);
  });

  it('lists only the top missing skills', () => {
    const names = Array.from({ length: 7 }, (_, index) => `Skill ${index}`);
    const jobs = [buildJob({ requirements: requirements(...names) })];

    expect(buildDashboardView(jobs, new Set()).missing).toHaveLength(DASHBOARD_MISSING_LIMIT);
  });

  it('leaves the owned skills out of the missing ones', () => {
    const jobs = [buildJob({ requirements: requirements('C#', 'Go') })];

    const names = buildDashboardView(jobs, new Set(['c#'])).missing.map((skill) => skill.name);

    expect(names).toEqual(['Go']);
  });

  it('sizes the source bars against the source with most jobs', () => {
    const jobs = [
      buildJob({ id: 'a', source: 'gupy', changes: walk('applied', 'inReview') }),
      buildJob({ id: 'b', source: 'gupy', changes: walk('applied') }),
      buildJob({ id: 'c', source: 'indeed', changes: walk('saved') }),
    ];

    expect(buildDashboardView(jobs, new Set()).sources).toEqual([
      { source: 'gupy', jobs: 2, barPercent: 100, responsePercent: 50 },
      { source: 'indeed', jobs: 1, barPercent: 50, responsePercent: undefined },
    ]);
  });

  it('keeps only the latest moves', () => {
    const jobs = [
      buildJob({ changes: walk('saved', 'applied', 'inReview', 'interview', 'offer') }),
    ];
    const many = [...jobs, ...jobs.map((job) => ({ ...job, id: 'other' }))];

    expect(buildDashboardView(many, new Set()).moves).toHaveLength(DASHBOARD_MOVES_LIMIT);
  });

  it('counts the standing offers with their companies', () => {
    const jobs = [
      buildJob({ id: 'a', company: 'Acme', changes: walk('applied', 'offer') }),
      buildJob({ id: 'b', company: 'Globex', changes: walk('applied') }),
    ];

    expect(buildDashboardView(jobs, new Set()).offers).toEqual({ count: 1, companies: ['Acme'] });
  });

  it('has no offers without jobs', () => {
    expect(buildDashboardView([], new Set()).offers).toEqual({ count: 0, companies: [] });
  });
});
