import {
  buildJobRows,
  countSentAndSaved,
  defaultMoveDay,
  historyNewestFirst,
  isMoveDayAllowed,
  moveDayRange,
  moveTargets,
  suggestedTarget,
} from './applications-view';
import { buildJob, walk } from './job-builder.testing';

const TODAY = new Date(2026, 10, 12, 10, 0);

describe('countSentAndSaved', () => {
  it('counts the jobs that left saved and the ones still saved', () => {
    const jobs = [
      buildJob({ id: 'a' }),
      buildJob({ id: 'b', changes: walk('saved', 'applied') }),
      buildJob({ id: 'c', changes: walk('applied', 'rejected') }),
    ];

    expect(countSentAndSaved(jobs)).toEqual({ sent: 2, saved: 1 });
  });

  it('is zero for no jobs', () => {
    expect(countSentAndSaved([])).toEqual({ sent: 0, saved: 0 });
  });
});

describe('buildJobRows', () => {
  it('lists the jobs in board order, status first', () => {
    const jobs = [
      buildJob({ id: 'offer', changes: walk('applied', 'offer') }),
      buildJob({ id: 'saved' }),
      buildJob({ id: 'applied', changes: walk('applied') }),
    ];

    const rows = buildJobRows(jobs, new Set());

    expect(rows.map((row) => row.job.id)).toEqual(['saved', 'applied', 'offer']);
  });

  it('carries the requirement match and the last move day', () => {
    const job = buildJob({
      requirements: [
        { name: 'C#', level: 'required' },
        { name: 'SQL', level: 'required' },
      ],
      changes: walk('saved', 'applied'),
    });

    const [row] = buildJobRows([job], new Set(['c#']));

    expect(row.match).toEqual({ met: 1, total: 2 });
    expect(row.lastMove).toBe('2026-11-02');
  });
});

describe('move targets', () => {
  it('excludes the current status', () => {
    expect(moveTargets('inReview')).toEqual(['saved', 'applied', 'interview', 'offer', 'rejected']);
  });

  it('suggests the next status on the board', () => {
    expect(suggestedTarget('applied')).toBe('inReview');
  });

  it('suggests the first other status after the last one', () => {
    expect(suggestedTarget('rejected')).toBe('saved');
  });
});

describe('move days', () => {
  it('runs from the last change to tomorrow', () => {
    const job = buildJob({ changes: walk('saved', 'applied') });

    expect(moveDayRange(job, TODAY)).toEqual({ min: '2026-11-02', max: '2026-11-13' });
  });

  it('defaults to today', () => {
    expect(defaultMoveDay(buildJob(), TODAY)).toBe('2026-11-12');
  });

  it('defaults to the last change day when it is ahead of today', () => {
    const job = buildJob({ changes: [{ status: 'saved', on: '2026-11-13' }] });

    expect(defaultMoveDay(job, TODAY)).toBe('2026-11-13');
  });

  it.each([
    ['2026-11-01', false],
    ['2026-11-02', true],
    ['2026-11-13', true],
    ['2026-11-14', false],
    ['', false],
  ])('judges %s allowed: %s', (day, allowed) => {
    expect(isMoveDayAllowed(day, { min: '2026-11-02', max: '2026-11-13' })).toBe(allowed);
  });
});

describe('historyNewestFirst', () => {
  it('lists the latest day first without touching the job', () => {
    const job = buildJob({ changes: walk('saved', 'applied', 'inReview') });

    expect(historyNewestFirst(job).map((change) => change.status)).toEqual([
      'inReview',
      'applied',
      'saved',
    ]);
    expect(job.statusChanges[0].status).toBe('saved');
  });

  it('puts the newest of two changes on one day first', () => {
    const job = buildJob({
      changes: [
        { status: 'applied', on: '2026-11-05' },
        { status: 'inReview', on: '2026-11-05' },
      ],
    });

    expect(historyNewestFirst(job)[0].status).toBe('inReview');
  });
});
