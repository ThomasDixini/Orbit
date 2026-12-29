import { ChromeStore } from './adapters/chrome/chrome-store';
import { HttpOrbitJobs } from './adapters/orbit/http-orbit-jobs';
import { RecordApplications } from './application/record-applications';
import { ExtensionMessage } from './messages';

const store = new ChromeStore();
const recorder = new RecordApplications(new HttpOrbitJobs(() => store.read('orbit')), store);

// Only the background talks to Orbit: a page of LinkedIn may not call an address of this computer.
chrome.runtime.onMessage.addListener((message: ExtensionMessage, _sender, answer) => {
  if (message.kind === 'openOptions') void chrome.runtime.openOptionsPage();
  if (message.kind === 'record') void recorder.record(message.application).then(answer);
  if (message.kind === 'flush') void recorder.flush().then(answer);
  return message.kind !== 'openOptions';
});

chrome.action.onClicked.addListener(() => void chrome.runtime.openOptionsPage());
chrome.runtime.onStartup.addListener(() => void recorder.flush());
