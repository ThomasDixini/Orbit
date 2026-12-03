import { buildJob, walk } from './job-builder.testing';
import { recentMoves } from './recent-moves';

describe('recentMoves', () => {
  it('is empty for no jobs', () => {
    expect(recentMoves([], 5)).toEqual([]);
  });

  it('flattens every change with the job identity', () => {
    const job = buildJob({
      id: 'j1',
      title: 'Dev',
      company: 'Acme',
      source: 'gupy',
      changes: walk('saved'),
    });

    expect(recentMoves([job], 5)).toEqual([
      {
        jobId: 'j1',
        title: 'Dev',
        company: 'Acme',
        source: 'gupy',
        status: 'saved',
        on: '2026-11-01',
      },
    ]);
  });

  it('lists the newest day first across jobs', () => {
    const jobs = [
      buildJob({ id: 'a', changes: walk('saved', 'applied') }),
      buildJob({ id: 'b', changes: walk('saved', 'applied', 'interview') }),
    ];

    expect(recentMoves(jobs, 10).map((move) => `${move.jobId}:${move.on}`)).toEqual([
      'b:2026-11-03',
      'a:2026-11-02',
      'b:2026-11-02',
      'a:2026-11-01',
      'b:2026-11-01',
    ]);
  });

  it('puts the later history position first on the same day', () => {
    const job = buildJob({
      changes: [
        { status: 'applied', on: '2026-11-05' },
        { status: 'rejected', on: '2026-11-05' },
      ],
    });

    expect(recentMoves([job], 10).map((move) => move.status)).toEqual(['rejected', 'applied']);
  });

  it('limits the list', () => {
    const job = buildJob({ changes: walk('saved', 'applied', 'interview') });

    expect(recentMoves([job], 2).map((move) => move.status)).toEqual(['interview', 'applied']);
  });

  it('returns nothing for a zero limit', () => {
    expect(recentMoves([buildJob()], 0)).toEqual([]);
  });
});
