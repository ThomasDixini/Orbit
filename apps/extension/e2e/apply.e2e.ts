import { BrowserContext, chromium, expect, Page, test } from '@playwright/test';
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { FakeOrbit } from './fake-orbit';

const SEARCH = 'https://www.linkedin.com/jobs/search-results/?keywords=.NET&f_AL=true';
let orbit: FakeOrbit;
let browser: BrowserContext;

test.beforeEach(async () => {
  orbit = new FakeOrbit();
  const extension = resolve('dist');
  // Only a full browser loads extensions, not the headless shell. E2E_BROWSER=msedge uses the installed Edge.
  browser = await chromium.launchPersistentContext('', {
    channel: process.env['E2E_BROWSER'] ?? 'chromium',
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  const page = await build({ entryPoints: ['e2e/linkedin-page.ts'], bundle: true, write: false });
  const body = `<!doctype html><meta charset="utf-8"><body><script>${page.outputFiles[0].text}</script>`;
  // Nothing of this test reaches the real LinkedIn.
  await browser.route('https://www.linkedin.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body }),
  );
});

test.afterEach(async () => {
  await browser.close();
  orbit.stop();
});

async function openOptions(): Promise<Page> {
  const worker = browser.serviceWorkers()[0] ?? (await browser.waitForEvent('serviceworker'));
  const page = await browser.newPage();
  await page.goto(new URL('options.html', worker.url()).href);
  return page;
}

async function setUp(options: Page): Promise<void> {
  const answers = { yearsOfExperience: { 'C#': 4 }, customAnswers: [] };
  await options.locator('#presetName').fill('.NET');
  await options.locator('#presetResume').setInputFiles({
    name: 'cv.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4'),
  });
  await options.locator('#presetForm button').click();
  await expect(options.locator('#presets li')).toHaveCount(1);
  await options.locator('#import').setInputFiles({
    name: 'answers.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(answers)),
  });
  await expect(options.locator('#years')).toHaveValue('C# = 4');
  await options.locator('#address').fill(await orbit.start());
  await options.locator('#token').fill('test-token');
  await options.locator('#orbitForm button').click();
  await expect(options.locator('#token')).toHaveValue('');
}

async function run(search: Page): Promise<void> {
  await search.locator('#start').click();
  await expect(search.locator('#stop')).toBeVisible();
  await expect(search.locator('#start')).toBeVisible({ timeout: 40_000 });
}

const sent = (search: Page) => search.evaluate(() => window.site.sent);

test('applies to the filtered jobs, learns a new question and sends only what the user approves', async () => {
  const options = await openOptions();
  await setUp(options);
  const search = await browser.newPage();
  await search.goto(SEARCH);

  await run(search);

  expect(await sent(search)).toEqual([{ id: '1', answers: ['cv.pdf', '4'] }]);
  expect(orbit.calls).toHaveLength(1);
  expect(orbit.calls[0]).toContain('PUT /api/jobs/li-1 {"title":"Dev 1","company":"Acme"');

  await options.reload();
  await options.getByLabel('Usa Kafka?').fill('Não');
  await options.locator('#new button').first().click();
  await expect(options.locator('#answers')).toContainText('Usa Kafka?');
  await options.locator('#review').check();
  await options.locator('#runForm button').click();
  await search.reload();
  await search.locator('#start').click();
  await search.locator('#skip').click();
  await search.locator('#send').click();
  await expect(search.locator('#start')).toBeVisible({ timeout: 40_000 });

  expect(await sent(search)).toEqual([{ id: '2', answers: ['cv.pdf', 'No'] }]);
});

test('shows the panel only in the job search and asks to reload the page after an update', async () => {
  const options = await openOptions();
  await setUp(options);
  const search = await browser.newPage();
  await search.goto(SEARCH);
  await expect(search.locator('#start')).toBeVisible();

  await search.evaluate(() => history.pushState(null, '', '/feed/'));
  await expect(search.locator('#start')).toBeHidden();
  await search.evaluate(() => history.back());
  await expect(search.locator('#start')).toBeVisible();

  // Updating the extension leaves the panel of an open page behind, cut off from the extension.
  await options.evaluate(() => chrome.runtime.reload()).catch(() => undefined);
  await search.locator('#start').click();

  await expect(search.locator('#status')).toHaveText(/recarregue|reload/i);
  await expect(search.locator('#start')).toBeVisible();
});
