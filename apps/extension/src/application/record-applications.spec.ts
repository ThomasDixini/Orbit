import { describe, expect, it } from 'vitest';
import { FakeOrbit, FakePending } from '../testing/fakes';
import { RecordApplications, SentApplication } from './record-applications';

const application = (jobId: string): SentApplication => ({
  jobId,
  title: 'Dev',
  company: 'Acme',
  place: 'Brasil (Remoto)',
  resumeName: 'cv.pdf',
  on: '2026-12-28',
});

describe('RecordApplications', () => {
  it('creates a job Orbit does not know', async () => {
    const orbit = new FakeOrbit();

    expect(await new RecordApplications(orbit, new FakePending()).record(application('li-1'))).toBe(
      0,
    );
    expect(orbit.calls).toEqual(['create li-1']);
  });

  it('only moves a job the user had saved, keeping its notes', async () => {
    const orbit = new FakeOrbit({ 'li-1': 'saved' });

    await new RecordApplications(orbit, new FakePending()).record(application('li-1'));

    expect(orbit.calls).toEqual(['applied li-1 2026-12-28']);
  });

  it('leaves a job already past saved as it is', async () => {
    const orbit = new FakeOrbit({ 'li-1': 'interview' });

    await new RecordApplications(orbit, new FakePending()).record(application('li-1'));

    expect(orbit.calls).toEqual([]);
  });

  it('keeps applications while Orbit is closed and delivers them later, in order', async () => {
    const orbit = new FakeOrbit();
    const recorder = new RecordApplications(orbit, new FakePending());
    orbit.online = false;

    const left = await Promise.all(['li-1', 'li-2'].map((id) => recorder.record(application(id))));
    orbit.online = true;

    expect(left).toEqual([1, 2]);
    expect(await recorder.flush()).toBe(0);
    expect(orbit.calls).toEqual(['create li-1', 'create li-2']);
  });
});
