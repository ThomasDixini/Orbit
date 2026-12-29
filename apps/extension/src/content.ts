import { ChromeStore } from './adapters/chrome/chrome-store';
import { wasReplaced } from './adapters/chrome/extension-life';
import { StoredJournal } from './adapters/chrome/stored-journal';
import { LinkedInForm } from './adapters/linkedin/linkedin-form';
import { LinkedInJobList } from './adapters/linkedin/linkedin-job-list';
import { ApplyToJob } from './application/apply-to-job';
import { ApplyToList } from './application/apply-to-list';
import { ExtensionMessage } from './messages';
import { Panel } from './ui/panel';
import { Session } from './ui/session';
import { text } from './ui/texts';

const JOB_SEARCH = /^\/jobs\/(search|collections)/;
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
    panel.say(wasReplaced() ? RELOAD_PAGE : text('failed', messageOf(error)));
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

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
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

async function offerPresets(): Promise<void> {
  if (session === undefined) panel.offer((await store.read('settings')).presets);
}

/** In the job search, and during a run wherever it goes: the open form has an address outside the search. */
function showWhereUseful(): void {
  panel.show(session !== undefined || JOB_SEARCH.test(location.pathname));
}

chrome.storage.onChanged.addListener((changes) => {
  if ('settings' in changes) void offerPresets();
});
// LinkedIn changes pages and opens windows without loading a new page, so both are checked now and then.
setInterval(showWhereUseful, PLACE_CHECK_MS);
showWhereUseful();
void offerPresets();
void tell({ kind: 'flush' });
