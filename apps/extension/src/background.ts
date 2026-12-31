import { BrowserTabs, SessionErrandBook } from './adapters/chrome/browser-tabs';
import { ChromeStore } from './adapters/chrome/chrome-store';
import { ShortLinks } from './adapters/linkedin/short-links';
import { HttpOrbitJobs } from './adapters/orbit/http-orbit-jobs';
import { HttpPostWriter } from './adapters/orbit/http-post-writer';
import { ErrandDesk } from './application/errand-desk';
import { RecordApplications } from './application/record-applications';
import { ExtensionMessage } from './messages';

const store = new ChromeStore();
const access = () => store.read('orbit');
const recorder = new RecordApplications(new HttpOrbitJobs(access), store);
const writer = new HttpPostWriter(
  access,
  () => store.read('author'),
  () => chrome.runtime.getPlatformInfo(),
);
const shortLinks = new ShortLinks();
const desk = new ErrandDesk(new BrowserTabs(), new SessionErrandBook());

// Only the background talks to Orbit and opens tabs: a page of LinkedIn may do neither.
chrome.runtime.onMessage.addListener((message: ExtensionMessage, sender, answer) => {
  void replyTo(message, sender.tab?.id ?? -1).then(answer);
  return true;
});

async function replyTo(message: ExtensionMessage, tab: number): Promise<unknown> {
  switch (message.kind) {
    case 'openOptions':
      return chrome.runtime.openOptionsPage();
    case 'record':
      return recorder.record(message.application);
    case 'flush':
      return recorder.flush();
    case 'writePost':
      return writer.write(message.brief);
    case 'suggestPosts':
      return writer.suggest();
    case 'followLink':
      return shortLinks.follow(message.address);
    default:
      return replyAboutErrand(message, tab);
  }
}

type ErrandMessage = Extract<
  ExtensionMessage,
  {
    kind:
      | 'beginErrand'
      | 'errandNews'
      | 'myErrand'
      | 'adoptErrand'
      | 'describeErrand'
      | 'beat'
      | 'endErrand';
  }
>;

function replyAboutErrand(message: ErrandMessage, tab: number): Promise<unknown> {
  switch (message.kind) {
    case 'beginErrand':
      return desk.begin(message.job, message.presetId, tab);
    case 'errandNews':
      return desk.news(tab, message.stopping);
    case 'myErrand':
      return desk.errandOf(tab);
    case 'adoptErrand':
      return desk.adopt(message.job, message.presetId, tab);
    case 'describeErrand':
      return desk.describe(tab, message.job);
    case 'beat':
      return desk.beat(tab, message.sending);
    case 'endErrand':
      return desk.end(tab, message.outcome);
  }
}

chrome.tabs.onRemoved.addListener((tab) => void desk.closed(tab));
chrome.action.onClicked.addListener(() => void chrome.runtime.openOptionsPage());
chrome.runtime.onStartup.addListener(() => void recorder.flush());
