import { ChromeStore, Settings } from './adapters/chrome/chrome-store';
import { BackgroundErrands } from './adapters/chrome/background-errands';
import { tell } from './adapters/chrome/background-messages';
import { wasReplaced } from './adapters/chrome/extension-life';
import { StoredJournal } from './adapters/chrome/stored-journal';
import { LinkedInFeed } from './adapters/linkedin/linkedin-feed';
import { LinkedInForm } from './adapters/linkedin/linkedin-form';
import { LinkedInJobList, ListScope } from './adapters/linkedin/linkedin-job-list';
import { LinkedInJobPage, readJobPage } from './adapters/linkedin/linkedin-job-page';
import { LinkedInPostList } from './adapters/linkedin/linkedin-post-list';
import { LinkedInPostWindow } from './adapters/linkedin/linkedin-post-window';
import { ApplyAnywhere, ApplyOnSite } from './application/apply-on-site';
import { ApplyToJob } from './application/apply-to-job';
import { ApplyToList } from './application/apply-to-list';
import { JobApplier, JobList, LinkTracer } from './application/ports';
import { PostWriter, Written } from './application/post-ports';
import { PublishPost } from './application/publish-post';
import { isReachable } from './domain/contact';
import { JobCard } from './domain/outcome';
import { PostDrafts, PostIdea, withPublished } from './domain/post';
import { isSettled } from './domain/settled';
import { formAddress } from './domain/sites';
import { Failures } from './ui/failures';
import { Panel } from './ui/panel';
import { PostStudio } from './ui/post-studio';
import { Session } from './ui/session';
import { SiteVisit } from './ui/site-visit';
import { text } from './ui/texts';

const JOB_SEARCH = /^\/jobs\/(search|collections)/;
const POST_SEARCH = /^\/search\/results\/content/;
// The page of one post is under /feed/ too, and LinkedIn's post window has an address of its own.
const FEED = /^\/(feed(?!\/update)|sharing)(\/|$)/;
const PLACE_CHECK_MS = 300;

const store = new ChromeStore();
const failures = new Failures();

let session: Session | undefined;
/** Whether the panel was last offered for the posts of a search, instead of for its jobs. */
let offeredForPosts = false;

/** Runs from the press of start to the end, and always says why it stopped. */
async function start(presetId: string): Promise<void> {
  if (session !== undefined) return;
  try {
    await run(presetId);
  } catch (error) {
    panel.say(failures.explain(error));
  }
  session = undefined;
  panel.running(false);
}

async function run(presetId: string): Promise<void> {
  const settings = await store.settings();
  const preset = settings.presets.find((candidate) => candidate.id === presetId);
  if (preset === undefined) return;
  session = new Session(settings.reviewBeforeSend ? (job) => panel.askToSend(job) : undefined);
  panel.running(true);
  const everywhere = mayLeave(settings);
  panel.say(text(startWords(settings)));
  const journal = new StoredJournal(
    store,
    (application) => tell({ kind: 'record', application }),
    (entry) => panel.list(entry),
  );
  const jobs = jobsHere(settings.profile.city, { everywhere, isDone });
  const list = new ApplyToList(jobs, applierFor(session), journal, session);
  panel.finish(await list.execute({ ...settings, preset }));
}

/** LinkedIn's form opens over the list; every other one has a tab of its own. */
function applierFor(run: Session): JobApplier {
  return new ApplyAnywhere(
    new ApplyToJob(new LinkedInForm(), run, run),
    new ApplyOnSite(new BackgroundErrands(tell), run),
  );
}

/** Whether the user wants applications on the sites of the companies, and these can reach them back. */
function mayLeave({ companySites, profile }: Settings): boolean {
  return companySites && isReachable(profile.contact);
}

function startWords(settings: Settings): string {
  if (mayLeave(settings)) return isPostSearch() ? 'applyingToPosts' : 'applyingEverywhere';
  return settings.companySites ? 'applyingWithoutContact' : 'applying';
}

function isPostSearch(): boolean {
  return POST_SEARCH.test(location.pathname);
}

/** The jobs of the open search: its results, or what its posts announce. */
function jobsHere(city: string, scope: ListScope): JobList {
  const tracer: LinkTracer = {
    follow: (address) => tell({ kind: 'followLink', address }) as Promise<string>,
  };
  return isPostSearch() ? new LinkedInPostList(city, scope, tracer) : new LinkedInJobList(scope);
}

/** Leaves LinkedIn's page of a job for the one of its company, which finds the application waiting for it. */
async function goOnToCompany(job: JobCard): Promise<boolean> {
  if (!mayLeave(await store.settings())) return false;
  await tell({ kind: 'describeErrand', job });
  location.assign(formAddress(job.address ?? ''));
  return true;
}

/** Whether a job needs nothing more from a run: applied to, or already on the list of the user. */
async function isDone(job: JobCard): Promise<boolean> {
  const byHand = (await store.read('byHand')).some((entry) => entry.job.id === job.id);
  return byHand || isSettled(await store.read('settled'), job);
}

async function openOptions(): Promise<void> {
  try {
    await tell({ kind: 'openOptions' });
  } catch (error) {
    if (wasReplaced()) panel.say(failures.explain(error));
  }
}

function stop(): void {
  if (session !== undefined) session.stopped = true;
  panel.say(text('stopping'));
  panel.decided(false);
}

const panel = new Panel({
  start: (presetId) => void start(presetId),
  stop,
  openOptions: () => void openOptions(),
});

const writer: PostWriter = {
  write: (brief) => tell({ kind: 'writePost', brief }) as Promise<Written<PostDrafts>>,
  suggest: () => tell({ kind: 'suggestPosts' }) as Promise<Written<readonly PostIdea[]>>,
};

const studio = new PostStudio({
  writer,
  publisher: new PublishPost(new LinkedInPostWindow(), async (written) =>
    store.write('author', withPublished(await store.read('author'), written)),
  ),
  picker: new LinkedInFeed(),
  openOptions: () => void openOptions(),
  explain: (error) => failures.explain(error),
});

const visit = new SiteVisit(
  store,
  () => new LinkedInJobPage(goOnToCompany),
  () => readJobPage(),
  'orbit-job-panel',
);

async function offerPresets(): Promise<void> {
  offeredForPosts = isPostSearch();
  const ready = offeredForPosts ? 'readyPosts' : 'ready';
  if (session === undefined) panel.offer((await store.settings()).presets, ready);
}

/** In the searches, and during a run wherever it goes: the open form has an address outside the search. */
function showWhereUseful(): void {
  panel.show(session !== undefined || JOB_SEARCH.test(location.pathname) || isPostSearch());
  studio.panel.show(FEED.test(location.pathname));
  if (session === undefined) visit.showWhereUseful();
  if (offeredForPosts !== isPostSearch()) void offerPresets();
}

chrome.storage.onChanged.addListener((changes) => {
  if ('settings' in changes) void offerPresets();
});
// LinkedIn changes pages and opens windows without loading a new page, so both are checked now and then.
setInterval(showWhereUseful, PLACE_CHECK_MS);
showWhereUseful();
void offerPresets();
void visit.begin();
void tell({ kind: 'flush' });
