import { LinkTracer } from '../../application/ports';
import { isShortLink } from '../../domain/sites';

const WAIT_MS = 10_000;
// LinkedIn answers a short link with a page that warns about leaving the site and holds the real address.
const WAY_OUT = /external_url_click[^>]*href="([^"]+)"/;

type Get = (address: string, options: RequestInit) => Promise<Response>;

/** The links LinkedIn shortens in posts. Runs in the background: a page may not read another site. */
export class ShortLinks implements LinkTracer {
  constructor(private readonly get: Get = (address, options) => fetch(address, options)) {}

  /** @example await new ShortLinks().follow('https://lnkd.in/dAbCdEfG') // 'https://acme.inhire.app/vagas/1' */
  async follow(address: string): Promise<string> {
    if (!isShortLink(address)) return address;
    try {
      const options = { credentials: 'omit', signal: AbortSignal.timeout(WAIT_MS) } as const;
      const page = await this.get(address, options);
      const wayOut = WAY_OUT.exec(await page.text())?.[1].replaceAll('&amp;', '&');
      return wayOut ?? (page.url || address);
    } catch {
      // The short link still works for the user, who finds it on their list.
      return address;
    }
  }
}
