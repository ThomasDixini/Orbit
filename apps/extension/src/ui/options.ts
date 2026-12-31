import { ChromeStore, Settings } from '../adapters/chrome/chrome-store';
import { Contact, EMPTY_CONTACT } from '../domain/contact';
import { importAnswers } from '../domain/import-answers';
import { importAuthor } from '../domain/import-author';
import { Preset, Profile, SavedAnswer, withAnswer } from '../domain/profile';
import { LogEntry } from '../domain/run-log';
import { withoutJob, withSettled } from '../domain/settled';
import { parseYears, writeYears } from '../domain/years';
import { ExtensionMessage } from '../messages';
import { toPageFile } from './files';
import { describe } from './outcome-text';
import { text, translate } from './texts';

const store = new ChromeStore();
const CONTACT_PARTS = Object.keys(EMPTY_CONTACT) as (keyof Contact)[];

function part<T extends HTMLElement = HTMLInputElement>(id: string): T {
  return document.getElementById(id) as T;
}

async function change(update: (settings: Settings) => Settings): Promise<void> {
  await store.write('settings', update(await store.settings()));
  await draw();
}

function changeProfile(update: (profile: Profile) => Profile): Promise<void> {
  return change((settings) => ({ ...settings, profile: update(settings.profile) }));
}

async function draw(): Promise<void> {
  const { profile, presets, dailyLimit, reviewBeforeSend, companySites } = await store.settings();
  const [orbit, author] = [await store.read('orbit'), await store.read('author')];
  part('city').value = profile.city;
  part('clt').value = String(profile.salary?.clt ?? '');
  part('pj').value = String(profile.salary?.pj ?? '');
  part('unknown').value = String(profile.salary?.unknownContract ?? '');
  part<HTMLTextAreaElement>('years').value = writeYears(profile.yearsOfExperience);
  part('limit').value = String(dailyLimit);
  part('review').checked = reviewBeforeSend;
  part('companySites').checked = companySites;
  CONTACT_PARTS.forEach((name) => (contactField(name).value = profile.contact[name]));
  part('acceptsPrivacyTerms').checked = profile.acceptsPrivacyTerms;
  part('address').value = orbit.address;
  part<HTMLTextAreaElement>('facts').value = author.facts;
  part<HTMLTextAreaElement>('neverMention').value = author.neverMention.join('\n');
  part('token').placeholder = text(orbit.token === '' ? 'noToken' : 'tokenSaved');
  part('presets').replaceChildren(...presets.map(presetLine));
  part('answers').replaceChildren(...profile.answers.map(answerLine));
  await drawWhatIsLeft();
}

/** What the runs left for the user: the questions to answer and the jobs to apply to. */
async function drawWhatIsLeft(): Promise<void> {
  part('new').replaceChildren(...(await store.read('newQuestions')).map(newQuestionLine));
  part('byHand').replaceChildren(...[...(await store.read('byHand'))].reverse().map(byHandLine));
}

function contactField(name: keyof Contact): HTMLInputElement {
  return part(`contact-${name}`);
}

function line(label: string, ...controls: HTMLElement[]): HTMLElement {
  const item = document.createElement('li');
  const words = document.createElement('span');
  words.textContent = label;
  item.append(words, ...controls);
  return item;
}

function button(key: string, act: () => Promise<void>): HTMLButtonElement {
  const made = document.createElement('button');
  made.type = 'button';
  made.textContent = text(key);
  made.addEventListener('click', () => void act());
  return made;
}

function presetLine(preset: Preset): HTMLElement {
  const remove = () =>
    change((settings) => ({
      ...settings,
      presets: settings.presets.filter((other) => other.id !== preset.id),
    }));
  return line(`${preset.name} · ${preset.resume.fileName}`, button('remove', remove));
}

function answerLine(saved: SavedAnswer): HTMLElement {
  const remove = () =>
    changeProfile((profile) => ({
      ...profile,
      answers: profile.answers.filter((other) => other.question !== saved.question),
    }));
  return line(`${saved.question} → ${saved.answer}`, button('remove', remove));
}

/** A job the user applies to by hand; once done, no run comes back to it. */
function byHandLine({ job, outcome }: LogEntry): HTMLElement {
  const link = document.createElement('a');
  link.href = job.address ?? '';
  link.target = '_blank';
  link.rel = 'noreferrer';
  link.textContent = text('openJob');
  const done = async () => {
    await store.write('settled', withSettled(await store.read('settled'), job));
    await store.write('byHand', withoutJob(await store.read('byHand'), job.id));
    await draw();
  };
  const words = `${job.title} · ${job.company}: ${describe(outcome)}`;
  return line(words, link, button('done', done));
}

function newQuestionLine(question: string): HTMLElement {
  const field = document.createElement('input');
  field.setAttribute('aria-label', question);
  const save = async () => {
    if (field.value.trim() === '') return;
    await forget(question);
    await changeProfile((profile) => withAnswer(profile, { question, answer: field.value.trim() }));
  };
  const dismiss = async () => {
    await forget(question);
    await draw();
  };
  return line(question, field, button('save', save), button('dismiss', dismiss));
}

async function forget(question: string): Promise<void> {
  const waiting = await store.read('newQuestions');
  await store.write(
    'newQuestions',
    waiting.filter((other) => other !== question),
  );
}

async function addPreset(): Promise<void> {
  const [name, file] = [part('presetName').value.trim(), part('presetResume').files?.[0]];
  if (name === '' || file === undefined) return say('presetIncomplete');
  const { fileName, base64 } = await toPageFile(file);
  const preset: Preset = { id: crypto.randomUUID(), name, resume: { fileName, base64 } };
  part<HTMLFormElement>('presetForm').reset();
  await change((settings) => ({ ...settings, presets: [...settings.presets, preset] }));
}

/** Hands the text of the chosen file on, and shows why when it is not the file expected. */
async function importFile(id: string, use: (written: string) => Promise<void>): Promise<void> {
  const written = await part(id).files?.[0]?.text();
  if (written === undefined) return;
  try {
    await use(written);
    say('imported');
  } catch (error) {
    part('message').textContent = String(error);
  }
}

async function saveProfile(): Promise<void> {
  const [clt, pj, unknownContract] = ['clt', 'pj', 'unknown'].map((id) => Number(part(id).value));
  const salary =
    clt > 0 && pj > 0 && unknownContract > 0 ? { clt, pj, unknownContract } : undefined;
  const city = part('city').value.trim();
  const yearsOfExperience = parseYears(part<HTMLTextAreaElement>('years').value);
  await changeProfile((profile) => ({ ...profile, city, salary, yearsOfExperience }));
  say('saved');
}

async function saveContact(): Promise<void> {
  const written = CONTACT_PARTS.map((name) => [name, contactField(name).value.trim()]);
  const contact = Object.fromEntries(written) as unknown as Contact;
  const acceptsPrivacyTerms = part('acceptsPrivacyTerms').checked;
  await changeProfile((profile) => ({ ...profile, contact, acceptsPrivacyTerms }));
  say('saved');
}

async function saveRun(): Promise<void> {
  const dailyLimit = Math.max(1, Math.floor(Number(part('limit').value) || 1));
  const [reviewBeforeSend, companySites] = [part('review').checked, part('companySites').checked];
  await change((settings) => ({ ...settings, dailyLimit, reviewBeforeSend, companySites }));
  say('saved');
}

async function useAuthor(written: string): Promise<void> {
  await store.write('author', importAuthor(written));
  await draw();
}

async function saveAuthor(): Promise<void> {
  const facts = part<HTMLTextAreaElement>('facts').value.trim();
  const names = part<HTMLTextAreaElement>('neverMention').value.split('\n');
  const neverMention = names.map((name) => name.trim()).filter(Boolean);
  await store.write('author', { ...(await store.read('author')), facts, neverMention });
  say('saved');
}

async function saveOrbit(): Promise<void> {
  const before = await store.read('orbit');
  const token = part('token').value.trim() || before.token;
  await store.write('orbit', { address: part('address').value.trim(), token });
  part('token').value = '';
  const flush: ExtensionMessage = { kind: 'flush' };
  const left = Number(await chrome.runtime.sendMessage(flush));
  await draw();
  part('message').textContent = left === 0 ? text('saved') : text('waiting', String(left));
}

function say(key: string): void {
  part('message').textContent = text(key);
}

function onSubmit(id: string, act: () => Promise<void>): void {
  part<HTMLFormElement>(id).addEventListener('submit', (event) => {
    event.preventDefault();
    void act();
  });
}

translate(document);
onSubmit('presetForm', addPreset);
onSubmit('profileForm', saveProfile);
onSubmit('contactForm', saveContact);
onSubmit('runForm', saveRun);
onSubmit('orbitForm', saveOrbit);
onSubmit('authorForm', saveAuthor);
part('import').addEventListener(
  'change',
  () =>
    void importFile('import', (written) =>
      changeProfile((profile) => importAnswers(profile, written)),
    ),
);
part('importAuthor').addEventListener('change', () => void importFile('importAuthor', useAuthor));
void draw();
