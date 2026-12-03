import { buildJob, walk } from './job-builder.testing';
import { bestRespondingSource, sourceStats } from './job-sources';

describe('sourceStats', () => {
  it('is empty for no jobs', () => {
    expect(sourceStats([])).toEqual([]);
  });

  it('counts jobs, applied and responded per source', () => {
    const jobs = [
      buildJob({ id: 'a', source: 'gupy', changes: walk('saved') }),
      buildJob({ id: 'b', source: 'gupy', changes: walk('applied', 'interview') }),
      buildJob({ id: 'c', source: 'gupy', changes: walk('applied') }),
    ];

    expect(sourceStats(jobs)).toEqual([
      { source: 'gupy', jobs: 3, applied: 2, responded: 1, responseRate: 0.5 },
    ]);
  });

  it('has a zero rate when nothing was applied to', () => {
    const jobs = [buildJob({ source: 'indeed' })];

    expect(sourceStats(jobs)[0].responseRate).toBe(0);
  });

  it('sorts by job count, then by source order', () => {
    const jobs = [
      buildJob({ id: 'a', source: 'other' }),
      buildJob({ id: 'b', source: 'gupy' }),
      buildJob({ id: 'c', source: 'other' }),
      buildJob({ id: 'd', source: 'linkedIn' }),
    ];

    expect(sourceStats(jobs).map((stats) => stats.source)).toEqual(['other', 'linkedIn', 'gupy']);
  });
});

describe('bestRespondingSource', () => {
  it('is undefined when nothing was applied to', () => {
    expect(bestRespondingSource([buildJob()])).toBeUndefined();
  });

  it('picks the highest response rate', () => {
    const jobs = [
      buildJob({ id: 'a', source: 'linkedIn', changes: walk('applied') }),
      buildJob({ id: 'b', source: 'gupy', changes: walk('applied', 'inReview') }),
    ];

    expect(bestRespondingSource(jobs)?.source).toBe('gupy');
  });

  it('breaks a tie by more applications', () => {
    const jobs = [
      buildJob({ id: 'a', source: 'linkedIn', changes: walk('applied', 'inReview') }),
      buildJob({ id: 'b', source: 'gupy', changes: walk('applied', 'inReview') }),
      buildJob({ id: 'c', source: 'gupy', changes: walk('applied', 'inReview') }),
    ];

    expect(bestRespondingSource(jobs)?.source).toBe('gupy');
  });

  it('breaks a full tie by source order', () => {
    const jobs = [
      buildJob({ id: 'a', source: 'gupy', changes: walk('applied', 'inReview') }),
      buildJob({ id: 'b', source: 'linkedIn', changes: walk('applied', 'inReview') }),
    ];

    expect(bestRespondingSource(jobs)?.source).toBe('linkedIn');
  });

  it('ignores sources with only saved jobs', () => {
    const jobs = [
      buildJob({ id: 'a', source: 'linkedIn', changes: walk('saved') }),
      buildJob({ id: 'b', source: 'gupy', changes: walk('applied') }),
    ];

    expect(bestRespondingSource(jobs)?.source).toBe('gupy');
  });
});
