import { describe, expect, it } from 'vitest';
import { LinkTracer } from '../../application/ports';
import { JobCard } from '../../domain/outcome';
import { FakeLinkedInPosts, FakePost } from '../../testing/fake-linkedin-posts';
import { ListScope } from './linkedin-job-list';
import { LinkedInPostList } from './linkedin-post-list';

// jsdom draws nothing, so it has no place to scroll to.
Element.prototype.scrollIntoView = () => undefined;

const GUPY = 'https://acme.gupy.io/jobs/7';
const EVERYWHERE: ListScope = { everywhere: true, isDone: async () => false };

class FakeTracer implements LinkTracer {
  async follow(address: string): Promise<string> {
    return address === 'https://lnkd.in/dAb' ? GUPY : address;
  }
}

function post(changes: Partial<FakePost>): FakePost {
  return { author: 'Bia', text: 'Vaga .NET', ...changes };
}

async function jobsOf(pages: FakePost[][], scope = EVERYWHERE): Promise<JobCard[]> {
  new FakeLinkedInPosts(pages);
  const list = new LinkedInPostList('Lima', scope, new FakeTracer(), 300);
  const jobs: JobCard[] = [];
  for (let job = await list.next(); job; job = await list.next()) jobs.push(job);
  return jobs;
}

describe('LinkedInPostList', () => {
  it('goes down the posts, bringing more at the end', async () => {
    const jobs = await jobsOf([
      [post({ links: ['https://lnkd.in/dAb'] }), post({ text: 'Bom dia, rede!' })],
      [post({ card: { id: '9', company: 'Globex' } })],
    ]);

    expect(jobs).toMatchObject([
      { id: 'gupy-7', address: GUPY, company: 'Bia', announced: true },
      {
        id: '9',
        title: 'Dev 9',
        company: 'Globex',
        place: 'Brasil (Remoto)',
        address: 'https://www.linkedin.com/jobs/view/9/',
      },
    ]);
  });

  it('gives each job of a post its turn, and passes over the ones that are done', async () => {
    const links = [GUPY, 'https://acme.gupy.io/jobs/8', 'https://acme.gupy.io/jobs/9'];
    const isDone: ListScope['isDone'] = async ({ id }) => id === 'gupy-8';

    const jobs = await jobsOf([[post({ links })]], { everywhere: true, isDone });

    expect(jobs.map(({ id, obstacle }) => [id, obstacle])).toEqual([
      ['gupy-7', 'severalJobs'],
      ['gupy-9', 'severalJobs'],
    ]);
  });

  it('names a job asked for by e-mail after its post', async () => {
    const [first, second] = await jobsOf([
      [
        post({ text: 'Vaga A, envie o currículo para rh@acme.com' }),
        post({ text: 'Vaga B, envie o currículo para rh@acme.com' }),
      ],
    ]);

    expect(first).toMatchObject({ address: 'mailto:rh@acme.com', obstacle: 'byEmail' });
    expect(first.id).toMatch(/^post-[0-9a-f]{16}$/);
    expect(second.id).not.toBe(first.id);
  });

  it('stays on LinkedIn when the user wants no other site', async () => {
    const pages = [[post({ links: [GUPY] }), post({ card: { id: '9', company: 'Globex' } })]];

    const jobs = await jobsOf(pages, { ...EVERYWHERE, everywhere: false });

    expect(jobs.map(({ id }) => id)).toEqual(['9']);
  });
});
