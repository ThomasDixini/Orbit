import { BrowserContext, chromium, Page } from '@playwright/test';
import { build } from 'esbuild';
import { resolve } from 'node:path';

/**
 * Opens a browser with the built extension and, in the place of every page of LinkedIn, the stand-in that this
 * script draws. Nothing of the tests reaches the real site.
 */
export async function openBrowser(siteScript: string): Promise<BrowserContext> {
  const extension = resolve('dist');
  // Only a full browser loads extensions, not the headless shell. E2E_BROWSER=msedge uses the installed Edge.
  const browser = await chromium.launchPersistentContext('', {
    channel: process.env['E2E_BROWSER'] ?? 'chromium',
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  const page = await build({ entryPoints: [siteScript], bundle: true, write: false });
  const body = `<!doctype html><meta charset="utf-8"><body><script>${page.outputFiles[0].text}</script>`;
  await browser.route('https://www.linkedin.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body }),
  );
  return browser;
}

/** Opens the options page of the extension. */
export async function openOptions(browser: BrowserContext): Promise<Page> {
  const worker = browser.serviceWorkers()[0] ?? (await browser.waitForEvent('serviceworker'));
  const page = await browser.newPage();
  await page.goto(new URL('options.html', worker.url()).href);
  return page;
}
