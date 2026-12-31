import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SentApplication } from '../../application/record-applications';
import { HttpOrbitJobs } from './http-orbit-jobs';

/** Orbit's answers over HTTP, with what it was asked. */
class FakeOrbitServer {
  readonly calls: { url: string; init: RequestInit }[] = [];
  status = 200;

  readonly fetch = async (url: string, init: RequestInit): Promise<Response> => {
    this.calls.push({ url, init });
    return new Response(JSON.stringify([{ id: 'li-1', status: 'saved' }]), { status: this.status });
  };
}

const APPLICATION: SentApplication = {
  jobId: 'li-7',
  title: 'x'.repeat(90),
  company: 'Acme',
  place: 'São Paulo, SP (Híbrido)',
  resumeName: 'cv.pdf',
  on: '2026-12-28',
};

let server: FakeOrbitServer;
const orbit = new HttpOrbitJobs(async () => ({ address: 'http://localhost:5050/', token: 'test' }));

beforeEach(() => {
  server = new FakeOrbitServer();
  vi.stubGlobal('fetch', server.fetch);
});

describe('HttpOrbitJobs', () => {
  it('finds the status of a job, with the user token', async () => {
    expect(await orbit.statusOf('li-1')).toBe('saved');
    expect(await orbit.statusOf('li-2')).toBeUndefined();
    expect(server.calls[0].url).toBe('http://localhost:5050/api/jobs');
    expect(server.calls[0].init.headers).toMatchObject({ Authorization: 'Bearer test' });
  });

  it('creates the job as applied, within the limits of Orbit', async () => {
    await orbit.create(APPLICATION);

    const { url, init } = server.calls[0];
    expect([init.method, url]).toEqual(['PUT', 'http://localhost:5050/api/jobs/li-7']);
    expect(JSON.parse(init.body as string)).toEqual({
      title: 'x'.repeat(80),
      company: 'Acme',
      source: 'linkedIn',
      workMode: 'hybrid',
      requirements: [],
      initialStatus: 'applied',
      on: '2026-12-28',
      url: 'https://www.linkedin.com/jobs/view/7',
      notes:
        'Candidatura enviada via Easy Apply em 2026-12-28 com cv.pdf.\nLocal: São Paulo, SP (Híbrido)',
    });
  });

  it.each([
    ['li-7', 'https://jobs.lever.co/acme/1', 'linkedIn', 'https://www.linkedin.com/jobs/view/7'],
    ['web-1', 'https://jobs.lever.co/acme/1', 'companySite', 'https://jobs.lever.co/acme/1'],
    ['gupy-9', 'https://acme.gupy.io/jobs/9', 'gupy', 'https://acme.gupy.io/jobs/9'],
  ])('says where %s was applied to at %s', async (jobId, address, source, url) => {
    await orbit.create({ ...APPLICATION, jobId, address });

    const job = JSON.parse(server.calls[0].init.body as string);
    expect(job).toMatchObject({ source, url });
    expect(job.notes).toMatch(
      /^Candidatura enviada via formulário (Lever|Gupy) \([a-z.]+\) em 2026/,
    );
  });

  it('counts a job applied to on its own LinkedIn page as Easy Apply', async () => {
    const address = 'https://www.linkedin.com/jobs/view/7/';

    await orbit.create({ ...APPLICATION, jobId: 'li-7', address });

    expect(JSON.parse(server.calls[0].init.body as string).notes).toContain('via Easy Apply em');
  });

  it.each([
    ['Brasil (Remoto)', 'remote'],
    ['São Paulo, SP', 'onSite'],
  ])('reads the work mode of "%s"', async (place, workMode) => {
    await orbit.create({ ...APPLICATION, place });

    expect(JSON.parse(server.calls[0].init.body as string)).toMatchObject({ workMode });
  });

  it('moves a saved job to applied', async () => {
    await orbit.markApplied('li-1', '2026-12-28');

    expect(server.calls[0].url).toBe('http://localhost:5050/api/jobs/li-1/moves');
    expect(server.calls[0].init.body).toBe('{"status":"applied","on":"2026-12-28"}');
  });

  it('fails when Orbit refuses, naming the answer', async () => {
    server.status = 401;

    await expect(orbit.statusOf('li-1')).rejects.toThrow('received 401');
  });
});
