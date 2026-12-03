import { JOBS_SECTIONS } from './jobs-section';

describe('JOBS_SECTIONS', () => {
  it('lists the dashboard, the applications and the skills tabs in order', () => {
    expect(JOBS_SECTIONS.map((section) => [section.label, section.path])).toEqual([
      ['Dashboard', '/jobs'],
      ['Applications', '/jobs/applications'],
      ['Skills', '/jobs/skills'],
    ]);
  });
});
