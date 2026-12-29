import { ChromeStore, Settings } from '../adapters/chrome/chrome-store';
import { importAnswers } from '../domain/import-answers';
import { Preset, Profile, Resume, SavedAnswer, withAnswer } from '../domain/profile';
import { parseYears, writeYears } from '../domain/years';
import { ExtensionMessage } from '../messages';
import { text, translate } from './texts';

const store = new ChromeStore();

function part<T extends HTMLElement = HTMLInputElement>(id: string): T {
  return document.getElementById(id) as T;
}

async function change(update: (settings: Settings) => Settings): Promise<void> {
  await store.write('settings', update(await store.read('settings')));
  await draw();
}

function changeProfile(update: (profile: Profile) => Profile): Promise<void> {
  return change((settings) => ({ ...settings, profile: update(settings.profile) }));
}

async function draw(): Promise<void> {
  const { profile, presets, dailyLimit, reviewBeforeSend } = await store.read('settings');
  const orbit = await store.read('orbit');
  part('city').value = profile.city;
  part('clt').value = String(profile.salary?.clt ?? '');
  part('pj').value = String(profile.salary?.pj ?? '');
  part('unknown').value = String(profile.salary?.unknownContract ?? '');
  part<HTMLTextAreaElement>('years').value = writeYears(profile.yearsOfExperience);
  part('limit').value = String(dailyLimit);
  part('review').checked = reviewBeforeSend;
  part('address').value = orbit.address;
  part('token').placeholder = text(orbit.token === '' ? 'noToken' : 'tokenSaved');
  part('presets').replaceChildren(...presets.map(presetLine));
  part('answers').replaceChildren(...profile.answers.map(answerLine));
  part('new').replaceChildren(...(await store.read('newQuestions')).map(newQuestionLine));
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

async function readResume(file: File): Promise<Resume> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const letters = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  return { fileName: file.name, base64: btoa(letters) };
}

async function addPreset(): Promise<void> {
  const [name, file] = [part('presetName').value.trim(), part('presetResume').files?.[0]];
  if (name === '' || file === undefined) return say('presetIncomplete');
  const preset: Preset = { id: crypto.randomUUID(), name, resume: await readResume(file) };
  part<HTMLFormElement>('presetForm').reset();
  await change((settings) => ({ ...settings, presets: [...settings.presets, preset] }));
}

async function importFile(): Promise<void> {
  const written = await part('import').files?.[0]?.text();
  if (written === undefined) return;
  try {
    await changeProfile((profile) => importAnswers(profile, written));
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

async function saveRun(): Promise<void> {
  const dailyLimit = Math.max(1, Math.floor(Number(part('limit').value) || 1));
  const reviewBeforeSend = part('review').checked;
  await change((settings) => ({ ...settings, dailyLimit, reviewBeforeSend }));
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
onSubmit('runForm', saveRun);
onSubmit('orbitForm', saveOrbit);
part('import').addEventListener('change', () => void importFile());
void draw();
