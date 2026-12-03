import { REQUIREMENT_LEVELS, SOURCES, STATUSES, WORK_MODES } from './jobs';
import { LEVEL_LABELS, SOURCE_LABELS, STATUS_LABELS, WORK_MODE_LABELS } from './job-labels';

describe('job labels', () => {
  it('names every source', () => {
    expect(SOURCES.map((source) => SOURCE_LABELS[source])).toEqual([
      'LinkedIn',
      'Gupy',
      'Indeed',
      'Glassdoor',
      'Referral',
      'Company site',
      'Other site',
    ]);
  });

  it('names every work mode', () => {
    expect(WORK_MODES.map((mode) => WORK_MODE_LABELS[mode])).toEqual([
      'Remote',
      'Hybrid',
      'On-site',
    ]);
  });

  it('names every status in board order', () => {
    expect(STATUSES.map((status) => STATUS_LABELS[status])).toEqual([
      'Saved',
      'Submitted',
      'In review',
      'Interview',
      'Offer',
      'Rejected',
    ]);
  });

  it('names every requirement level', () => {
    expect(REQUIREMENT_LEVELS.map((level) => LEVEL_LABELS[level])).toEqual(['Required', 'Desired']);
  });
});
