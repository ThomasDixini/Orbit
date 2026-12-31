import { BrowserContext, chromium, Page, Worker } from '@playwright/test';
import { build } from 'esbuild';
import { resolve } from 'node:path';

/** The scripts that draw a stand-in, by the addresses it stands in for. */
export type StandIns = Readonly<Record<string, string>>;

/**
 * Opens a browser with the built extension and, in the place of every page of LinkedIn, the stand-in that this
 * script draws. Nothing of the tests reaches the real site, nor the others given in `others`.
 */
export async function openBrowser(
  siteScript: string,
  others: StandIns = {},
): Promise<BrowserContext> {
  const extension = resolve('dist');
  // Only a full browser loads extensions, not the headless shell. E2E_BROWSER=msedge uses the installed Edge.
  const browser = await chromium.launchPersistentContext('', {
    channel: process.env['E2E_BROWSER'] ?? 'chromium',
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
      // What no stand-in answers finds no server at all, instead of the real one.
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost',
    ],
  });
  const standIns = { 'https://www.linkedin.com/**': siteScript, ...others };
  for (const [addresses, script] of Object.entries(standIns)) {
    const body = await drawnBy(script);
    await browser.route(addresses, (route) => route.fulfill({ contentType: 'text/html', body }));
  }
  return browser;
}

async function drawnBy(script: string): Promise<string> {
  const page = await build({ entryPoints: [script], bundle: true, write: false });
  return `<!doctype html><meta charset="utf-8"><body><script>${page.outputFiles[0].text}</script>`;
}

/**
 * Lets the stand-ins answer the tabs the extension opens too: Playwright takes a moment to notice such a tab, and
 * its first request would be gone by then.
 */
async function holdNewTabs(worker: Worker): Promise<void> {
  await worker.evaluate(() => {
    const create = chrome.tabs.create.bind(chrome.tabs);
    const open = async ({ url }: chrome.tabs.CreateProperties): Promise<chrome.tabs.Tab> => {
      const tab = await create({ url: 'about:blank', active: true });
      setTimeout(() => void chrome.tabs.update(tab.id as number, { url }), 500);
      return tab;
    };
    Object.assign(chrome.tabs, { create: open });
  });
}

/** Opens the options page of the extension. */
export async function openOptions(browser: BrowserContext): Promise<Page> {
  const worker = browser.serviceWorkers()[0] ?? (await browser.waitForEvent('serviceworker'));
  await holdNewTabs(worker);
  const page = await browser.newPage();
  await page.goto(new URL('options.html', worker.url()).href);
  return page;
}
