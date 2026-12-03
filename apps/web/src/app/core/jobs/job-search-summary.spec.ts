import { buildJob, walk } from './job-builder.testing';
import { offers, summarizeJobSearch } from './job-search-summary';

const JOBS = [
  buildJob({ id: 'saved', changes: walk('saved') }),
  buildJob({ id: 'applied', changes: walk('saved', 'applied') }),
  buildJob({ id: 'review', changes: walk('applied', 'inReview') }),
  buildJob({ id: 'interview', changes: walk('applied', 'interview') }),
  buildJob({ id: 'offer', changes: walk('applied', 'interview', 'offer') }),
  buildJob({ id: 'rejected', changes: walk('applied', 'inReview', 'rejected') }),
];

describe('summarizeJobSearch', () => {
  it('is all zeros for no jobs', () => {
    const summary = summarizeJobSearch([]);

    expect(summary.mapped).toBe(0);
    expect(summary.responseRate).toBe(0);
    expect(summary.interviewRate).toBe(0);
    expect(summary.since).toBeUndefined();
    expect(summary.funnel.map((step) => step.share)).toEqual([0, 0, 0, 0]);
  });

  it('counts mapped, applied and saved jobs', () => {
    const summary = summarizeJobSearch(JOBS);

    expect(summary.mapped).toBe(6);
    expect(summary.applied).toBe(5);
    expect(summary.savedToApply).toBe(1);
  });

  it('counts jobs currently in review or interview as in progress', () => {
    expect(summarizeJobSearch(JOBS).inProgress).toBe(2);
  });

  it('computes the response rate over the applied jobs', () => {
    const summary = summarizeJobSearch(JOBS);

    expect(summary.responded).toBe(4);
    expect(summary.responseRate).toBeCloseTo(4 / 5);
  });

  it('counts interviews as jobs that reached the interview stage', () => {
    const summary = summarizeJobSearch(JOBS);

    expect(summary.interviews).toBe(2);
    expect(summary.interviewRate).toBeCloseTo(2 / 5);
  });

  it('reports the earliest status-change day', () => {
    expect(summarizeJobSearch(JOBS).since).toBe('2026-11-01');
  });

  it('builds the funnel with shares of the applied jobs', () => {
    const funnel = summarizeJobSearch(JOBS).funnel;

    expect(funnel.map((step) => [step.step, step.count])).toEqual([
      ['applied', 5],
      ['responded', 4],
      ['interview', 2],
      ['offer', 1],
    ]);
    expect(funnel[0].share).toBe(1);
    expect(funnel[3].share).toBeCloseTo(1 / 5);
  });
});

describe('offers', () => {
  it('keeps only jobs currently at offer', () => {
    expect(offers(JOBS).map((job) => job.id)).toEqual(['offer']);
  });
});
