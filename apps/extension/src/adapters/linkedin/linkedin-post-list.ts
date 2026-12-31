import { JobList, LinkTracer } from '../../application/ports';
import { Announcement, AnnouncedJob, announcedJobs } from '../../domain/announcement';
import { isOnLinkedIn, JobCard } from '../../domain/outcome';
import { linkedInJobId } from '../../domain/sites';
import { all, textOf, waitFor } from '../page/dom';
import { digestOf, jobIdAt } from '../sites/posting';
import { addressBehind, readCard } from './job-parts';
import { ListScope } from './linkedin-job-list';

const POST = '[componentkey^="update-card-focus"]';
const TEXT = '[data-testid="expandable-text-box"]';
const AUTHOR = 'a[href*="/in/"] p,a[href*="/company/"] p';
const JOB_LINK = 'a[href*="/jobs/view/"]';
const LINKS = `a[href*="/safety/go"],${TEXT} ${JOB_LINK}`;

/** The jobs announced in the posts of the search the user made on LinkedIn, from the first post down. */
export class LinkedInPostList implements JobList {
  private readonly seen = new Set<string>();
  private readonly waiting: JobCard[] = [];

  constructor(
    private readonly city: string,
    private readonly scope: ListScope,
    private readonly tracer: LinkTracer,
    private readonly moreMs = 5000,
  ) {}

  async next(): Promise<JobCard | undefined> {
    for (;;) {
      const job = this.waiting.shift() ?? (await this.fromNextPost());
      if (job === undefined || !(await this.scope.isDone(job))) return job;
    }
  }

  private async fromNextPost(): Promise<JobCard | undefined> {
    for (;;) {
      const post = this.unseen() ?? (await this.unseenBelow());
      if (post === undefined) return undefined;
      this.seen.add(keyOf(post));
      post.scrollIntoView({ block: 'center' });
      const [first, ...others] = await this.jobsOf(post);
      this.waiting.push(...others);
      if (first !== undefined) return first;
    }
  }

  private async jobsOf(post: HTMLElement): Promise<readonly JobCard[]> {
    const announcement = await this.read(post);
    const jobs = announcedJobs(announcement, this.city);
    const named = jobs.map((job) => withId(job, announcement.text));
    return (await Promise.all(named)).filter((job) => this.scope.everywhere || isOnLinkedIn(job));
  }

  private async read(post: HTMLElement): Promise<Announcement> {
    const [text, cards] = [post.querySelector<HTMLElement>(TEXT), all(post, JOB_LINK)];
    const addresses = all<HTMLAnchorElement>(post, LINKS).map(addressBehind);
    return {
      author: textOf(post.querySelector(AUTHOR)),
      text: text?.innerText ?? textOf(text),
      cards: cards.filter((card) => text?.contains(card) !== true).flatMap(cardOf),
      links: await Promise.all(addresses.map((address) => this.tracer.follow(address))),
    };
  }

  private unseen(): HTMLElement | undefined {
    return all<HTMLElement>(document, POST).find((post) => !this.seen.has(keyOf(post)));
  }

  /** The search brings more posts when its last one comes into view. */
  private unseenBelow(): Promise<HTMLElement | undefined> {
    all<HTMLElement>(document, POST).at(-1)?.scrollIntoView({ block: 'end' });
    return waitFor(() => this.unseen(), this.moreMs);
  }
}

function keyOf(post: Element): string {
  return post.getAttribute('componentkey') ?? '';
}

function cardOf(link: Element): readonly JobCard[] {
  const id = linkedInJobId((link as HTMLAnchorElement).href);
  return id === undefined ? [] : [readCard(link, id)];
}

/** A job asked for by e-mail has no page, so its post names it. */
async function withId(job: AnnouncedJob, text: string): Promise<JobCard> {
  if (job.address.startsWith('mailto:')) return { ...job, id: `post-${await digestOf(text)}` };
  return { ...job, id: linkedInJobId(job.address) ?? (await jobIdAt(job.address)) };
}
