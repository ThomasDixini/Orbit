import { beforeEach, describe, expect, it } from 'vitest';
import { jobIdAt, readPosting } from './posting';

const POSTING = {
  '@type': 'JobPosting',
  title: 'Dev .NET',
  hiringOrganization: { name: 'Acme' },
  jobLocation: { address: { addressLocality: 'Lima', addressRegion: 'SP' } },
  jobLocationType: 'TELECOMMUTE',
};

beforeEach(() => {
  document.body.innerHTML = '<h1>Backend</h1>';
});

describe('readPosting', () => {
  it('reads what the site tells search engines', async () => {
    document.body.innerHTML = `<script type="application/ld+json">{broken</script>
      <script type="application/ld+json">${JSON.stringify(POSTING)}</script>`;

    expect(await readPosting('https://acme.gupy.io/jobs/77?jobBoardSource=x')).toEqual({
      id: 'gupy-77',
      title: 'Dev .NET',
      company: 'Acme',
      place: 'Lima, SP (Remoto)',
      address: 'https://acme.gupy.io/jobs/77?jobBoardSource=x',
    });
  });

  it.each([
    ['https://acme.inhire.app/vagas/1/dev', 'acme'],
    ['https://jobs.lever.co/globex/1', 'globex'],
  ])('falls back to the heading and the address at %s', async (address, company) => {
    expect(await readPosting(address, 0)).toMatchObject({ title: 'Backend', company, place: '' });
  });

  it.each([
    ['https://boards.greenhouse.io/acme/jobs/12', 'gh-12'],
    // The same id the scout of the agents gives this page (posting_id.py).
    ['https://jobs.lever.co/acme/1/?utm_source=x', 'web-16afa77817eb7595'],
  ])('gives %s the id Orbit knows it by', async (address, id) => {
    expect(await jobIdAt(address)).toBe(id);
  });

  it('gives the page of a form the id of its job', async () => {
    const job = 'https://jobs.lever.co/acme/1';

    expect(await jobIdAt(`${job}/apply`)).toBe(await jobIdAt(job));
  });

  it('waits for a job the site draws after the page has loaded', async () => {
    document.body.innerHTML = '';
    setTimeout(() => (document.body.innerHTML = '<h1>Dev .NET</h1>'), 30);

    expect((await readPosting('https://acme.inhire.app/vagas/1')).title).toBe('Dev .NET');
  });
});
