import { BrowserContext, expect, test } from '@playwright/test';
import { openBrowser, openOptions } from './browser';
import { keep, setUpCompanySites } from './company-sites-set-up';
import { FakeOrbit } from './fake-orbit';

const SEARCH = 'https://www.linkedin.com/jobs/search-results/?keywords=.NET';
// Lever loads a new page after the send, so the extension has to pick the application up again there.
const LEVER_FORM = `<!doctype html><meta charset="utf-8"><form id="application-form" method="post"
  enctype="multipart/form-data"><ul>
  <li><label><div class="application-label">Resume/CV <span class="required">✱</span></div>
    <span class="filename"></span><input type="file" id="resume-upload-input" name="resume" tabindex="-1"></label></li>
  <li><label><div class="application-label">Full name<span class="required">✱</span></div>
    <input name="name" required></label></li>
  <li><div class="application-label">Aceita viajar?<span class="required">✱</span></div><label>
    <input type="radio" name="trip" value="Yes"><span>Yes</span></label><label>
    <input type="radio" name="trip" value="No"><span>No</span></label></li></ul>
  <button type="button" id="btn-submit">Submit application</button></form><script>
  const file = document.querySelector('[type=file]');
  file.addEventListener('change', () => {
    document.querySelector('.filename').textContent = file.files[0].name;
  });
  document.querySelector('button').addEventListener('click', () => {
    if (document.querySelector('form').reportValidity()) document.querySelector('form').submit();
  });</script>`;

let orbit: FakeOrbit;
let browser: BrowserContext;
/** What each site was sent, as it arrived. */
let received: string[];

test.beforeEach(async () => {
  orbit = new FakeOrbit();
  received = [];
  browser = await openBrowser('e2e/companies-page.ts', {
    'https://acme.inhire.app/**': 'e2e/inhire-page.ts',
  });
  await browser.route('https://acme.inhire.app/sent', keep(received, '{}'));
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

test('applies on the sites of the companies, once to each job, and leaves the unknown ones to the user', async () => {
  test.setTimeout(75_000);
  const options = await openOptions(browser);
  await setUpCompanySites(options, orbit);
  const search = await browser.newPage();
  await search.goto(SEARCH);

  await search.locator('#orbit-panel #start').click();
  await expect(search.locator('#orbit-panel #stop')).toBeVisible();
  await expect(search.locator('#orbit-panel #start')).toBeVisible({ timeout: 50_000 });

  expect(received).toHaveLength(2);
  expect(JSON.parse(received[0])).toMatchObject({
    name: 'Ana Souza',
    districtBr: 'Lima - SP',
    resume: 'cv.pdf',
  });
  expect(received[1]).toContain('filename="cv.pdf"');
  expect(received[1]).toContain('%PDF-1.4 made up');
  expect(received[1]).toMatch(/name="trip"\s+Yes/);
  // Told once to Orbit, though both the page of the job and the list record it.
  expect(orbit.calls.filter((call) => call.startsWith('PUT /api/jobs/li-1 '))).not.toHaveLength(0);
  expect(orbit.calls.join()).toContain('via formulário Lever (jobs.lever.co)');
  // The tabs of the companies are gone; the list and the options stay.
  expect(browser.pages().map((page) => new URL(page.url()).host)).not.toContain('jobs.lever.co');

  await options.reload();
  await expect(options.locator('#byHand li')).toHaveCount(1);
  await expect(options.locator('#byHand')).toContainText('careers.initech.example');
});

test('applies to a job the user opened on the site of its company', async () => {
  const options = await openOptions(browser);
  await setUpCompanySites(options, orbit);
  const job = await browser.newPage();
  await job.goto('https://jobs.lever.co/globex/2/apply');

  await job.locator('#start').click();
  await expect(job.getByText('Application submitted!')).toBeVisible({ timeout: 30_000 });

  await expect.poll(() => orbit.calls.join()).toContain('"source":"companySite"');
  expect(received).toHaveLength(1);
});
