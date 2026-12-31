import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Settings } from '../adapters/chrome/chrome-store';
import { skipped } from '../domain/outcome';
import { FakeChrome } from '../testing/fake-chrome';
import { jobCard } from '../testing/fakes';

const PAGE = readFileSync('public/options.html', 'utf-8');
let browser: FakeChrome;
const part = (id: string) => document.getElementById(id) as HTMLInputElement;
const settings = () => browser.kept['settings'] as Settings;
const submit = (id: string) => part(id).dispatchEvent(new Event('submit', { cancelable: true }));

function choose(id: string, file: File): void {
  Object.defineProperty(part(id), 'files', { value: [file], configurable: true });
  part(id).dispatchEvent(new Event('change'));
}

beforeEach(async () => {
  browser = FakeChrome.install();
  document.body.innerHTML = PAGE;
  vi.resetModules();
  await import('./options');
  await vi.waitFor(() => expect(part('limit').value).toBe('30'));
});

describe('options page', () => {
  it('adds a preset with its resume and removes it', async () => {
    part('presetName').value = '.NET';
    choose('presetResume', new File(['pdf'], 'cv.pdf'));
    submit('presetForm');
    await vi.waitFor(() => expect(part('presets').textContent).toContain('.NET · cv.pdf'));
    expect(settings().presets[0].resume.base64).toBe(btoa('pdf'));

    part('presets').querySelector('button')!.click();

    await vi.waitFor(() => expect(settings().presets).toEqual([]));
  });

  it('asks for a name and a file', () => {
    submit('presetForm');

    expect(part('message').textContent).toBe('presetIncomplete');
  });

  it('imports the answers of the agents and refuses another file', async () => {
    const answers = '{"customAnswers":[{"question":"Aceita PJ?","answer":"Sim"}]}';
    choose('import', new File([answers], 'answers.json'));
    await vi.waitFor(() => expect(part('message').textContent).toBe('imported'));
    expect(part('answers').textContent).toContain('Aceita PJ? → Sim');

    choose('import', new File(['{}'], 'other.json'));

    await vi.waitFor(() => expect(part('message').textContent).toContain('Expected a JSON file'));
  });

  it('saves the profile and the run', async () => {
    Object.entries({ city: 'Lima', clt: '1', pj: '2', unknown: '3', years: 'C# = 4' }).forEach(
      ([id, value]) => (part(id).value = value),
    );
    submit('profileForm');
    await vi.waitFor(() => expect(settings()?.profile.city).toBe('Lima'));
    expect(settings().profile).toMatchObject({
      salary: { clt: 1, pj: 2, unknownContract: 3 },
      yearsOfExperience: { 'C#': 4 },
    });

    part('limit').value = '12';
    part('review').checked = true;
    submit('runForm');

    await vi.waitFor(() => expect(settings()).toMatchObject({ dailyLimit: 12 }));
    expect(settings().reviewBeforeSend).toBe(true);
  });

  it('saves the contact and what the user accepts outside LinkedIn', async () => {
    part('contact-name').value = ' Ana Souza ';
    part('contact-phone').value = '(11) 99999-0000';
    part('acceptsPrivacyTerms').checked = true;
    submit('contactForm');
    await vi.waitFor(() => expect(settings()?.profile.contact.name).toBe('Ana Souza'));
    expect(settings().profile).toMatchObject({
      contact: { phone: '(11) 99999-0000', email: '' },
      acceptsPrivacyTerms: true,
    });

    part('companySites').checked = false;
    submit('runForm');

    await vi.waitFor(() => expect(settings().companySites).toBe(false));
  });

  it('lists the jobs to apply to by hand and settles the ones that are done', async () => {
    const job = { ...jobCard('1'), address: 'https://careers.acme.com/1' };
    const outcome = skipped('unsupportedSite', ['careers.acme.com']);
    await browser.storage.local.set({ byHand: [{ job, outcome, on: '2026-12-30' }] });
    submit('runForm');
    await vi.waitFor(() => expect(part('byHand').children).toHaveLength(1));
    expect(part('byHand').textContent).toContain('Acme: unsupportedSite · careers.acme.com');
    expect(part('byHand').querySelector('a')!.href).toBe(job.address);

    part('byHand').querySelector('button')!.click();

    await vi.waitFor(() => expect(part('byHand').children).toHaveLength(0));
    expect(browser.kept['settled']).toEqual(['1', 'careers.acme.com/1']);
  });

  it('turns a new question into a saved answer', async () => {
    await browser.storage.local.set({ newQuestions: ['Usa Kafka?', 'Usa Go?'] });
    submit('runForm');
    await vi.waitFor(() => expect(part('new').children).toHaveLength(2));
    const [kafka, go] = [...part('new').children];

    kafka.querySelector('input')!.value = 'Não';
    kafka.querySelector('button')!.click();
    await vi.waitFor(() => expect(browser.kept['newQuestions']).toEqual(['Usa Go?']));
    go.querySelectorAll('button')[1].click();

    await vi.waitFor(() => expect(browser.kept['newQuestions']).toEqual([]));
    await vi.waitFor(() =>
      expect(settings().profile.answers).toEqual([{ question: 'Usa Kafka?', answer: 'Não' }]),
    );
  });

  it('imports who signs the posts and lets the user change it', async () => {
    const file = '{"facts":"Backend.","neverMention":["Acme"],"recentPosts":["Deadlock"]}';
    choose('importAuthor', new File([file], 'author.json'));
    await vi.waitFor(() => expect(part('message').textContent).toBe('imported'));
    expect([part('facts').value, part('neverMention').value]).toEqual(['Backend.', 'Acme']);

    part('neverMention').value = 'Acme\n\n Globex ';
    submit('authorForm');

    await vi.waitFor(() =>
      expect(browser.kept['author']).toEqual({
        facts: 'Backend.',
        neverMention: ['Acme', 'Globex'],
        recentPosts: ['Deadlock'],
      }),
    );
  });

  it('keeps the token out of the page and says how many applications wait for Orbit', async () => {
    browser.reply = 2;
    part('token').value = 'test-token';
    submit('orbitForm');

    await vi.waitFor(() => expect(part('message').textContent).toBe('waiting 2'));

    expect(browser.kept['orbit']).toEqual({
      address: 'http://localhost:5050',
      token: 'test-token',
    });
    expect([part('token').value, part('token').placeholder]).toEqual(['', 'tokenSaved']);
  });
});
