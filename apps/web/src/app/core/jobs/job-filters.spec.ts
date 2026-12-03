import { buildJob, walk } from './job-builder.testing';
import { countBySource, filterJobs, groupByStatus } from './job-filters';

const JOBS = [
  buildJob({ id: 'a', title: 'Engenheiro Back-end', company: 'Ação Ltda', source: 'gupy' }),
  buildJob({
    id: 'b',
    title: 'Frontend developer',
    company: 'Acme',
    source: 'linkedIn',
    changes: walk('applied', 'inReview'),
  }),
  buildJob({
    id: 'c',
    title: 'Data engineer',
    company: 'Acme',
    source: 'linkedIn',
    changes: walk('applied'),
  }),
];

function ids(jobs: readonly { id: string }[]): readonly string[] {
  return jobs.map((job) => job.id);
}

describe('filterJobs', () => {
  it('keeps everything for a blank search and no other filter', () => {
    expect(ids(filterJobs(JOBS, { search: '  ', onlyAdvanced: false }))).toEqual(['a', 'b', 'c']);
  });

  it('matches the title ignoring case', () => {
    expect(ids(filterJobs(JOBS, { search: 'FRONTEND', onlyAdvanced: false }))).toEqual(['b']);
  });

  it('matches the company ignoring accents', () => {
    expect(ids(filterJobs(JOBS, { search: 'acao', onlyAdvanced: false }))).toEqual(['a']);
  });

  it('matches an accented query against plain text', () => {
    expect(ids(filterJobs(JOBS, { search: 'Engenhéiro', onlyAdvanced: false }))).toEqual(['a']);
  });

  it('narrows by source', () => {
    const filter = { search: '', source: 'linkedIn' as const, onlyAdvanced: false };

    expect(ids(filterJobs(JOBS, filter))).toEqual(['b', 'c']);
  });

  it('keeps only jobs that reached review when onlyAdvanced', () => {
    expect(ids(filterJobs(JOBS, { search: '', onlyAdvanced: true }))).toEqual(['b']);
  });

  it('combines every part of the filter', () => {
    const filter = { search: 'data', source: 'linkedIn' as const, onlyAdvanced: true };

    expect(filterJobs(JOBS, filter)).toEqual([]);
  });
});

describe('countBySource', () => {
  it('counts every source, zero included', () => {
    const counts = countBySource(JOBS);

    expect(counts.linkedIn).toBe(2);
    expect(counts.gupy).toBe(1);
    expect(counts.indeed).toBe(0);
  });
});

describe('groupByStatus', () => {
  it('makes a column per status in board order, empty ones included', () => {
    const columns = groupByStatus([]);

    expect(columns.map((column) => column.status)).toEqual([
      'saved',
      'applied',
      'inReview',
      'interview',
      'offer',
      'rejected',
    ]);
    expect(columns.every((column) => column.jobs.length === 0)).toBe(true);
  });

  it('puts jobs in the column of their current status', () => {
    const columns = groupByStatus(JOBS);

    expect(ids(columns[0].jobs)).toEqual(['a']);
    expect(ids(columns[2].jobs)).toEqual(['b']);
  });

  it('sorts cards newest status day first', () => {
    const jobs = [
      buildJob({ id: 'old', changes: [{ status: 'applied', on: '2026-11-01' }] }),
      buildJob({ id: 'new', changes: [{ status: 'applied', on: '2026-11-09' }] }),
    ];

    expect(ids(groupByStatus(jobs)[1].jobs)).toEqual(['new', 'old']);
  });
});
