import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChromeStore } from '../adapters/chrome/chrome-store';
import { RECIPES } from '../adapters/sites/recipes';
import { SiteForm, SiteWaits } from '../adapters/sites/site-form';
import { FakeChrome } from '../testing/fake-chrome';
import { FakeInHire } from '../testing/fake-inhire';
import { jobCard, PRESET, PROFILE } from '../testing/fakes';
import { SiteVisit } from './site-visit';

const WAITS: SiteWaits = {
  open: 200,
  search: 200,
  load: 200,
  upload: 200,
  page: 400,
  send: 400,
  person: 400,
  settle: 1,
};
const JOB = { ...jobCard('1'), address: 'https://acme.inhire.app/vagas/1' };
const ERRAND = { job: JOB, presetId: 'dotnet', tab: 7, sending: false };

let browser: FakeChrome;
const root = () => document.querySelector('#orbit-panel')!.shadowRoot!;
const part = (id: string) => root().getElementById(id)!;
const told = (kind: string) =>
  browser.messages.filter((message) => (message as { kind: string }).kind === kind);

function pick(field: HTMLInputElement, file: { fileName: string }): void {
  Object.defineProperty(field, 'files', { value: [{ name: file.fileName }], configurable: true });
  field.dispatchEvent(new Event('change', { bubbles: true }));
}

function visit(): SiteVisit {
  return new SiteVisit(
    new ChromeStore(),
    (watch) => new SiteForm(RECIPES.InHire, watch, WAITS, pick),
    async () => ({ ...jobCard('web-1'), title: 'Dev .NET Pleno' }),
  );
}

beforeEach(async () => {
  browser = FakeChrome.install();
  await browser.storage.local.set({ settings: { presets: [PRESET], profile: PROFILE } });
});

describe('SiteVisit', () => {
  it('does the errand the page was opened for and tells how it ended', async () => {
    browser.replies['myErrand'] = ERRAND;
    const site = new FakeInHire();

    await visit().begin();

    expect(site.sent).toHaveLength(1);
    expect(told('endErrand')).toEqual([{ kind: 'endErrand', outcome: { kind: 'sent' } }]);
    expect(told('beat')).toEqual([{ kind: 'beat', sending: true }]);
    expect(told('record')).toMatchObject([{ application: { jobId: 'li-1' } }]);
  });

  it('gives a job known only from a post the words of its own page', async () => {
    const announced = { ...JOB, title: 'Vaga aberta!', company: 'Bia', announced: true };
    browser.replies['myErrand'] = { ...ERRAND, job: announced };
    new FakeInHire();

    await visit().begin();

    const job = { id: '1', address: JOB.address, title: 'Dev .NET Pleno', company: 'Acme' };
    expect(told('describeErrand')).toMatchObject([{ job }]);
    expect(told('record')).toMatchObject([{ application: { title: 'Dev .NET Pleno' } }]);
  });

  it('only looks for the end when the page loaded after the send', async () => {
    browser.replies['myErrand'] = { ...ERRAND, sending: true };
    document.body.innerHTML = '<p>Inscrição feita com sucesso!</p>';

    await visit().begin();

    expect(told('endErrand')).toEqual([{ kind: 'endErrand', outcome: { kind: 'sent' } }]);
  });

  it('waits for the user on a page they opened, and applies when they start it', async () => {
    browser.replies['myErrand'] = null;
    const site = new FakeInHire();
    const opened = visit();
    await opened.begin();
    opened.showWhereUseful();
    expect([part('status').textContent, site.sent.length]).toEqual(['readyHere', 0]);

    part('start').click();

    await vi.waitFor(() => expect(told('endErrand')).toHaveLength(1), 5000);
    expect(told('adoptErrand')).toMatchObject([
      { presetId: 'dotnet', job: { title: 'Dev .NET Pleno' } },
    ]);
    expect(site.sent).toHaveLength(1);
  });

  it('hides the panel where there is no job to apply to', async () => {
    document.body.innerHTML = '<p>Vagas</p>';
    const opened = visit();
    await opened.begin();

    opened.showWhereUseful();

    expect(document.querySelector<HTMLElement>('#orbit-panel')!.hidden).toBe(true);
  });

  it('stops before the send when the background says so', async () => {
    browser.replies['myErrand'] = ERRAND;
    browser.replies['beat'] = false;
    await browser.storage.local.set({
      settings: { presets: [PRESET], profile: PROFILE, reviewBeforeSend: true },
    });
    const site = new FakeInHire();

    await visit().begin();

    expect(site.sent).toEqual([]);
    expect(told('endErrand')).toEqual([{ kind: 'endErrand', outcome: { kind: 'stopped' } }]);
  });

  it('ends an errand whose preset is gone, so the list does not wait for it', async () => {
    browser.replies['myErrand'] = { ...ERRAND, presetId: 'gone' };
    new FakeInHire();

    await visit().begin();

    expect(told('endErrand')).toHaveLength(1);
  });
});
