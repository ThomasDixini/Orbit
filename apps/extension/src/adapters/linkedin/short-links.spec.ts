import { describe, expect, it } from 'vitest';
import { ShortLinks } from './short-links';

const SHORT = 'https://lnkd.in/dAbCdEfG';

/** A web that answers every address with this page. */
class FakeWeb {
  readonly asked: string[] = [];

  constructor(
    private readonly html: string,
    private readonly url = SHORT,
  ) {}

  readonly get = async (address: string): Promise<Response> => {
    this.asked.push(address);
    if (this.html === '') throw new TypeError('Failed to fetch');
    return { url: this.url, text: async () => this.html } as Response;
  };
}

describe('ShortLinks', () => {
  it('reads the address from the page that warns about leaving LinkedIn', async () => {
    const web = new FakeWeb(`<a href="https://www.linkedin.com/help">Saiba mais</a>
      <a class="x" data-tracking-control-name="external_url_click" data-tracking-will-navigate
        href="https://acme.inhire.app/vagas/1?a=1&amp;b=2">`);

    expect(await new ShortLinks(web.get).follow(SHORT)).toBe(
      'https://acme.inhire.app/vagas/1?a=1&b=2',
    );
  });

  it('takes the address it was sent to when LinkedIn does not warn', async () => {
    const job = 'https://www.linkedin.com/jobs/view/7/';

    expect(await new ShortLinks(new FakeWeb('<html>', job).get).follow(SHORT)).toBe(job);
  });

  it('keeps the short link when nothing answers', async () => {
    expect(await new ShortLinks(new FakeWeb('').get).follow(SHORT)).toBe(SHORT);
  });

  it('does not open any other link', async () => {
    const web = new FakeWeb('<html>');

    expect(await new ShortLinks(web.get).follow('https://acme.com/1')).toBe('https://acme.com/1');
    expect(web.asked).toEqual([]);
  });
});
