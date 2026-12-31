import { JobCard, SkipReason } from './outcome';
import { canApplyAt, hostOf, jobKey, linkedInJobAddress, linkedInJobId } from './sites';
import { mentions, plain } from './text';

const MAX_TITLE_LENGTH = 80;
const SEEKS_WORK =
  /(estou|sigo|continuo) (em|a|à) (busca|procura)|em busca de (uma )?(nova )?(oportunidade|recolocacao)|open ?to ?work|looking for (a )?new (job|role|opportunit)/;
const JOB_WORDS =
  /vaga|job|career|carreira|position|opportunit|oportunidade|recrut|talent|apply|candidat/;
const FORMS = /^(forms\.gle|docs\.google\.com\/forms|forms\.office\.com|bit\.ly)/;
const APPS_AND_CHATS = /^(apps\.apple\.com|play\.google\.com|t\.me|wa\.me|chat\.whatsapp\.com)$/;
const EMAIL = /[\w.+-]{1,64}@[\w-]{1,63}(\.[\w-]{2,63}){1,3}/;
const ASKS_FOR_RESUME = /curricul|\bcv\b|resume|candidat|apply/;
const ON_SITE = /presencial|hibrid|hybrid|on-?site|in-office/;
const REMOTE = /remot|home ?office|anywhere/;

/** A post, with what it links to. */
export interface Announcement {
  readonly author: string;
  readonly text: string;
  /** The LinkedIn jobs shown as a card below the text. */
  readonly cards: readonly JobCard[];
  /** The addresses behind its links. */
  readonly links: readonly string[];
}

/** A job of a post, before it gets the id its address gives it. */
export type AnnouncedJob = Omit<JobCard, 'id'> & { readonly address: string };

/**
 * The jobs a post announces. One the extension can apply to counts more than the rest of the links, which are often
 * the same job elsewhere; a post with none may still name a site or an e-mail for the user.
 * @example announcedJobs({ author: 'Ana', text: 'Vaga .NET', cards: [], links: ['https://acme.gupy.io/jobs/7'] }, 'Lima')
 */
export function announcedJobs(post: Announcement, city: string): readonly AnnouncedJob[] {
  if (SEEKS_WORK.test(plain(post.text))) return [];
  const within = knownJobs(post);
  if (within.length > 1) return within.map((job) => ({ ...job, obstacle: 'severalJobs' }));
  if (within.length === 1) return [withPlace(within[0], post, city)];
  const others = unique(post.links.filter(isLikelyJob).map((address) => fromPost(post, address)));
  return others.length > 0 ? others : askedByEmail(post);
}

function knownJobs(post: Announcement): readonly AnnouncedJob[] {
  const cards = post.cards.map((card) => ({ ...card, address: linkedInJobAddress(card.id) }));
  const linked = post.links.filter((link) => canApplyAt(link) && !isFrontPage(link));
  return unique([...cards, ...linked.map((address) => fromPost(post, plainAddress(address)))]);
}

function withPlace(job: AnnouncedJob, { text }: Announcement, city: string): AnnouncedJob {
  return isElsewhere(job.place || text, city) ? { ...job, obstacle: 'elsewhere' } : job;
}

/** Whether a job asks for presence in another city. The post search has no filter for it, as the job search does. */
function isElsewhere(words: string, city: string): boolean {
  const said = plain(words);
  return ON_SITE.test(said) && !REMOTE.test(said) && city !== '' && !mentions(words, city);
}

function askedByEmail(post: Announcement): readonly AnnouncedJob[] {
  const email = EMAIL.exec(post.text)?.[0];
  if (email === undefined || !ASKS_FOR_RESUME.test(plain(post.text))) return [];
  return [fromPost(post, `mailto:${email}`, 'byEmail')];
}

function fromPost(
  { author, text }: Announcement,
  address: string,
  obstacle?: SkipReason,
): AnnouncedJob {
  const [title] = text.trim().split('\n');
  const job = { title: title.slice(0, MAX_TITLE_LENGTH), company: author, place: '', address };
  return { ...job, announced: true, ...(obstacle && { obstacle }) };
}

/** LinkedIn's links to a job carry where the visit came from; the job has one address. */
function plainAddress(address: string): string {
  const id = linkedInJobId(address);
  return id === undefined ? address : linkedInJobAddress(id);
}

/** Posts also link to apps, groups, profiles and the front page of who posts. */
function isLikelyJob(address: string): boolean {
  const host = hostOf(address);
  if (host === '' || isFrontPage(address) || APPS_AND_CHATS.test(host)) return false;
  const page = host + new URL(address).pathname.toLowerCase();
  return JOB_WORDS.test(page) || FORMS.test(page);
}

function isFrontPage(address: string): boolean {
  return !URL.canParse(address) || new URL(address).pathname === '/';
}

function unique(jobs: readonly AnnouncedJob[]): readonly AnnouncedJob[] {
  const byKey = new Map([...jobs].reverse().map((job) => [jobKey(job.address), job]));
  return [...byKey.values()].reverse();
}
