import { BrowserContext, expect, Page, test } from '@playwright/test';
import { openBrowser, openOptions } from './browser';
import { FakeOrbit } from './fake-orbit';

const FEED = 'https://www.linkedin.com/feed/';
let orbit: FakeOrbit;
let browser: BrowserContext;

test.beforeEach(async () => {
  orbit = new FakeOrbit();
  browser = await openBrowser('e2e/feed-page.ts');
});

test.afterEach(async () => {
  await browser.close();
  orbit.stop();
});

async function setUp(options: Page): Promise<void> {
  await options.locator('#facts').fill('Backend desde 2022.');
  await options.locator('#neverMention').fill('Acme');
  await options.locator('#authorForm button').click();
  await expect(options.locator('#message')).not.toBeEmpty();
  await options.locator('#address').fill(await orbit.start());
  await options.locator('#token').fill('test-token');
  await options.locator('#orbitForm button').click();
  await expect(options.locator('#token')).toHaveValue('');
}

const published = (feed: Page) => feed.evaluate(() => window.feed.published);

test('writes about a post of the feed and publishes the version the user chose and changed', async () => {
  const options = await openOptions(browser);
  await setUp(options);
  const feed = await browser.newPage();
  await feed.goto(FEED);
  await feed.locator('#open').click();

  await feed.locator('#pick').click();
  await feed.getByText('Revisão de código por humanos').click();
  await feed.locator('#subject').fill('Discordo');
  await feed.locator('#write').click();
  await expect(feed.locator('#questions')).toHaveText('Qual foi a causa?');
  await feed.locator('#text').fill('Linha um.\n\nMinha linha.');
  await feed.locator('#publish').click();
  await expect(feed.locator('#result')).toBeHidden({ timeout: 20_000 });

  expect(orbit.calls).toHaveLength(1);
  expect(orbit.calls[0]).toContain('POST /api/post-drafts {"subject":"Discordo"');
  expect(orbit.calls[0]).toContain('"source":"Revisão de código por humanos acaba em 2027."');
  expect(orbit.calls[0]).toContain('"neverMention":["Acme"]');
  expect(await published(feed)).toEqual([{ text: 'Linha um.\n\nMinha linha.' }]);
  // The next request tells Orbit what was already said.
  await feed.locator('#subject').fill('Outro');
  await feed.locator('#write').click();
  await expect.poll(() => orbit.calls[1]).toContain('"recentPosts":["Linha um.');
});

test('schedules a post with its card, and leaves the last click to the user when asked', async () => {
  const options = await openOptions(browser);
  await setUp(options);
  const feed = await browser.newPage();
  await feed.goto(FEED);
  await feed.locator('#open').click();
  await feed.locator('#subject').fill('Deadlock');
  await feed.locator('#write').click();
  await feed.locator('#versions button').nth(1).click();
  await feed.locator('#image').selectOption('card');
  await expect(feed.locator('#card')).toBeVisible();
  await feed.locator('#later').check();
  await feed.locator('#when').fill('2099-01-05T09:07');

  await feed.locator('#fill').click();
  await expect(feed.locator('#site-send')).toHaveText('Agendar', { timeout: 20_000 });
  expect(await published(feed)).toEqual([]);
  await feed.locator('#site-send').click();

  await expect
    .poll(() => published(feed))
    .toEqual([{ text: 'Outra.', image: 'post.png', scheduledFor: '5/1/2099 09:07' }]);
});
