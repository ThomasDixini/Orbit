import { ChromeStore } from './adapters/chrome/chrome-store';
import { wasReplaced } from './adapters/chrome/extension-life';
import { StoredJournal } from './adapters/chrome/stored-journal';
import { LinkedInFeed } from './adapters/linkedin/linkedin-feed';
import { LinkedInForm } from './adapters/linkedin/linkedin-form';
import { LinkedInJobList } from './adapters/linkedin/linkedin-job-list';
import { LinkedInPostWindow } from './adapters/linkedin/linkedin-post-window';
import { ApplyToJob } from './application/apply-to-job';
import { ApplyToList } from './application/apply-to-list';
import { PostWriter, Written } from './application/post-ports';
import { PublishPost } from './application/publish-post';
import { PostDrafts, PostIdea, withPublished } from './domain/post';
import { ExtensionMessage } from './messages';
import { Panel } from './ui/panel';
import { PostStudio } from './ui/post-studio';
import { Session } from './ui/session';
import { text } from './ui/texts';

const JOB_SEARCH = /^\/jobs\/(search|collections)/;
// The page of one post is under /feed/ too, and LinkedIn's post window has an address of its own.
const FEED = /^\/(feed(?!\/update)|sharing)(\/|$)/;
const PLACE_CHECK_MS = 300;

const store = new ChromeStore();
const tell = async (message: ExtensionMessage): Promise<unknown> =>
  chrome.runtime.sendMessage(message);

// Read now: a page left behind by an update of the extension cannot read its texts any more.
const RELOAD_PAGE = text('reloadPage');

let session: Session | undefined;

/** Runs from the press of start to the end, and always says why it stopped. */
async function start(presetId: string): Promise<void> {
  if (session !== undefined) return;
  try {
    await run(presetId);
  } catch (error) {
    panel.say(explain(error));
  }
  session = undefined;
  panel.running(false);
}

async function run(presetId: string): Promise<void> {
  const settings = await store.read('settings');
  const preset = settings.presets.find((candidate) => candidate.id === presetId);
  if (preset === undefined) return;
  session = new Session(settings.reviewBeforeSend ? (job) => panel.askToSend(job) : undefined);
  panel.running(true);
  panel.say(text('applying'));
  const journal = new StoredJournal(
    store,
    (application) => tell({ kind: 'record', application }),
    (entry) => panel.list(entry),
  );
  const applyToJob = new ApplyToJob(new LinkedInForm(), session, session);
  const list = new ApplyToList(new LinkedInJobList(), applyToJob, journal, session);
  panel.finish(await list.execute({ ...settings, preset }));
}

function explain(error: unknown): string {
  if (wasReplaced()) return RELOAD_PAGE;
  return text('failed', error instanceof Error ? error.message : String(error));
}

async function openOptions(): Promise<void> {
  try {
    await tell({ kind: 'openOptions' });
  } catch {
    if (wasReplaced()) panel.say(RELOAD_PAGE);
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
  explain,
});

async function offerPresets(): Promise<void> {
  if (session === undefined) panel.offer((await store.read('settings')).presets);
}

/** In the job search, and during a run wherever it goes: the open form has an address outside the search. */
function showWhereUseful(): void {
  panel.show(session !== undefined || JOB_SEARCH.test(location.pathname));
  studio.panel.show(FEED.test(location.pathname));
}

chrome.storage.onChanged.addListener((changes) => {
  if ('settings' in changes) void offerPresets();
});
// LinkedIn changes pages and opens windows without loading a new page, so both are checked now and then.
setInterval(showWhereUseful, PLACE_CHECK_MS);
showWhereUseful();
void offerPresets();
void tell({ kind: 'flush' });
