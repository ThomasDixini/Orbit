import { BrowserContext, expect, test } from '@playwright/test';
import { openBrowser, openOptions } from './browser';
import { keep, setUpCompanySites } from './company-sites-set-up';
import { FakeOrbit } from './fake-orbit';

const SEARCH = 'https://www.linkedin.com/search/results/content/?keywords=vaga%20.net';
const LEVER_FORM = `<!doctype html><meta charset="utf-8"><h1>Dev .NET Globex</h1>
  <form id="application-form" method="post"><label><div class="application-label">Full name</div>
  <input name="name" required></label><button id="btn-submit">Submit application</button></form>`;

let orbit: FakeOrbit;
let browser: BrowserContext;
/** What each site was sent, as it arrived. */
let received: string[];

test.beforeEach(async () => {
  orbit = new FakeOrbit();
  received = [];
  browser = await openBrowser('e2e/posts-page.ts', {
    'https://acme.inhire.app/**': 'e2e/inhire-page.ts',
  });
  await browser.route('https://acme.inhire.app/sent', keep(received, '{}'));
  await browser.route('https://www.linkedin.com/sent', keep(received, '{}'));
  await browser.route('https://jobs.lever.co/**', async (route) =>
    route.request().method() === 'POST'
      ? keep(received, '<h3>Application submitted!</h3>')(route)
      : route.fulfill({ contentType: 'text/html', body: LEVER_FORM }),
  );
});

test.afterEach(async () => {
  await browser.close();
  orbit.stop();
});

test('applies to the jobs the posts announce, wherever each one takes applications', async () => {
  test.setTimeout(75_000);
  const options = await openOptions(browser);
  await setUpCompanySites(options, orbit);
  const search = await browser.newPage();
  await search.goto(SEARCH);
  await expect(search.locator('#orbit-panel #status')).toContainText('posts');

  await search.locator('#orbit-panel #start').click();
  await expect(search.locator('#orbit-panel #stop')).toBeVisible();
  await expect(search.locator('#orbit-panel #start')).toBeVisible({ timeout: 55_000 });

  // InHire, LinkedIn's own form, and Lever by way of LinkedIn's page of the job.
  expect(received).toHaveLength(3);
  expect(JSON.parse(received[0])).toMatchObject({ name: 'Ana Souza', resume: 'cv.pdf' });
  expect(JSON.parse(received[1])).toMatchObject([{ id: '7' }]);
  expect(received[2]).toContain('name=Ana+Souza');

  const calls = orbit.calls.join('\n');
  expect(calls).toMatch(/jobs\/li-7 \{"title":"Dev 7","company":"Acme".*via Easy Apply/);
  expect(calls).toMatch(/jobs\/li-8 \{"title":"Dev 8","company":"Globex".*formulário Lever/);
  expect(calls).not.toContain('Vaga na InHire');

  await options.reload();
  await expect(options.locator('#byHand li')).toHaveCount(1);
  await expect(options.locator('#byHand')).toContainText('rh@initech.example');
});
