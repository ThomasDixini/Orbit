import { buildJob, walk } from './job-builder.testing';
import {
  appliedOn,
  furthestStage,
  hasApplied,
  hasResponded,
  latestChangeDay,
  reachedStage,
  requirementMatch,
} from './job-progress';

describe('hasApplied', () => {
  it('is false for a job that is only saved', () => {
    expect(hasApplied(buildJob({ changes: walk('saved') }))).toBe(false);
  });

  it('is true once any change is not saved', () => {
    expect(hasApplied(buildJob({ changes: walk('saved', 'applied') }))).toBe(true);
  });
});

describe('hasResponded', () => {
  it('is false when the job was only applied', () => {
    expect(hasResponded(buildJob({ changes: walk('saved', 'applied') }))).toBe(false);
  });

  it('is true when the job was rejected after applying', () => {
    expect(hasResponded(buildJob({ changes: walk('applied', 'rejected') }))).toBe(true);
  });

  it('is true when the job went to an interview', () => {
    expect(hasResponded(buildJob({ changes: walk('applied', 'interview') }))).toBe(true);
  });

  it('is false for a job never applied to', () => {
    expect(hasResponded(buildJob({ changes: walk('saved') }))).toBe(false);
  });
});

describe('furthestStage', () => {
  it('is undefined when never applied', () => {
    expect(furthestStage(buildJob({ changes: walk('saved') }))).toBeUndefined();
  });

  it('is the highest stage reached even after a later rejection', () => {
    const job = buildJob({ changes: walk('applied', 'interview', 'rejected') });

    expect(furthestStage(job)).toBe('interview');
  });

  it('is applied when rejected right after applying', () => {
    expect(furthestStage(buildJob({ changes: walk('applied', 'rejected') }))).toBe('applied');
  });

  it('is applied when the only non-saved status is a rejection', () => {
    expect(furthestStage(buildJob({ changes: walk('saved', 'rejected') }))).toBe('applied');
  });

  it('is offer for a job at the offer stage', () => {
    expect(furthestStage(buildJob({ changes: walk('applied', 'offer') }))).toBe('offer');
  });
});

describe('reachedStage', () => {
  it('is true for the same or an earlier stage', () => {
    const job = buildJob({ changes: walk('applied', 'inReview') });

    expect(reachedStage(job, 'inReview')).toBe(true);
    expect(reachedStage(job, 'applied')).toBe(true);
  });

  it('is false for a later stage and for a job never applied', () => {
    const job = buildJob({ changes: walk('applied', 'inReview') });

    expect(reachedStage(job, 'interview')).toBe(false);
    expect(reachedStage(buildJob(), 'applied')).toBe(false);
  });
});

describe('appliedOn', () => {
  it('is the first day of a non-saved change', () => {
    const job = buildJob({ changes: walk('saved', 'applied', 'interview') });

    expect(appliedOn(job)).toBe('2026-11-02');
  });

  it('is undefined when never applied', () => {
    expect(appliedOn(buildJob({ changes: walk('saved') }))).toBeUndefined();
  });

  it('is the earliest day even when the changes are out of order', () => {
    const job = buildJob({
      changes: [
        { status: 'applied', on: '2026-11-09' },
        { status: 'interview', on: '2026-11-04' },
      ],
    });

    expect(appliedOn(job)).toBe('2026-11-04');
  });
});

describe('latestChangeDay', () => {
  it('is the newest day among the changes', () => {
    expect(latestChangeDay(buildJob({ changes: walk('saved', 'applied') }))).toBe('2026-11-02');
  });
});

describe('requirementMatch', () => {
  it('counts only required skills the user owns', () => {
    const job = buildJob({
      requirements: [
        { name: 'C#', level: 'required' },
        { name: 'SQL', level: 'required' },
        { name: 'Docker', level: 'desired' },
      ],
    });

    expect(requirementMatch(job, new Set(['c#', 'docker']))).toEqual({ met: 1, total: 2 });
  });

  it('matches names regardless of spacing and case', () => {
    const job = buildJob({ requirements: [{ name: ' Node  JS ', level: 'required' }] });

    expect(requirementMatch(job, new Set(['node js']))).toEqual({ met: 1, total: 1 });
  });

  it('is empty for a job without required skills', () => {
    expect(requirementMatch(buildJob(), new Set())).toEqual({ met: 0, total: 0 });
  });
});
