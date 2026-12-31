import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PublishPost } from '../../application/publish-post';
import { PageFile } from '../../domain/page-file';
import { ReadyPost } from '../../domain/post';
import { FakeLinkedInFeed, FeedQuirks } from '../../testing/fake-linkedin-feed';
import { ATTACH_EVENT } from '../page/file-handoff';
import { LinkedInPostWindow } from './linkedin-post-window';

const WAITS = { window: 400, upload: 400 };
const TEXT = 'Linha um.\n\nLinha dois.\n\n#dotnet';
const IMAGE = { fileName: 'post.png', type: 'image/png', base64: '' };
const leaving = new AbortController();

/** Does in jsdom what the part of the extension inside the page does in a browser: answers the file picker. */
function answerPickers(): void {
  let offered: PageFile | undefined;
  const take = (event: Event) => {
    offered = JSON.parse((event as CustomEvent<string>).detail) as PageFile;
  };
  document.addEventListener(ATTACH_EVENT, take, { signal: leaving.signal });
  vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (
    this: HTMLInputElement,
  ) {
    Object.defineProperty(this, 'files', { value: [{ name: offered?.fileName }] });
    this.dispatchEvent(new Event('change'));
  });
}

async function publish(post: Partial<ReadyPost>, quirks: FeedQuirks = {}) {
  const site = new FakeLinkedInFeed([], quirks);
  const publisher = new PublishPost(new LinkedInPostWindow(WAITS), async () => undefined);
  return { site, outcome: await publisher.execute({ text: TEXT, send: true, ...post }) };
}

beforeEach(answerPickers);
afterEach(() => vi.restoreAllMocks());

describe('LinkedInPostWindow', () => {
  it('publishes a text', async () => {
    const { site, outcome } = await publish({});

    expect(outcome).toEqual({ kind: 'published' });
    expect(site.published).toEqual([{ text: TEXT }]);
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('schedules a post with a picture', async () => {
    const { site, outcome } = await publish({ image: IMAGE, on: new Date(2027, 0, 5, 9, 7) });

    expect(outcome).toEqual({ kind: 'scheduled' });
    expect(site.published).toEqual([
      { text: TEXT, image: 'post.png', scheduledFor: '5/1/2027 09:07' },
    ]);
  });

  it('leaves the filled window to the user', async () => {
    const { site, outcome } = await publish({ send: false });

    expect(outcome).toEqual({ kind: 'filled' });
    expect(site.published).toEqual([]);
    expect(document.querySelector('[role=textbox]')?.textContent).toBe(TEXT);
  });

  it.each([
    ['open', { opens: false }],
    ['write', { keepsText: false }],
  ] as const)('publishes nothing when the site gets stuck at %s', async (at, quirks) => {
    const { site, outcome } = await publish({}, quirks);

    expect(outcome).toEqual({ kind: 'stuck', at });
    expect(site.published).toEqual([]);
  });

  it('says when the site did not confirm', async () => {
    expect((await publish({}, { confirms: false })).outcome).toEqual({ kind: 'unconfirmed' });
  });

  it('does not touch a window that was already open', async () => {
    const site = new FakeLinkedInFeed();
    document.body.insertAdjacentHTML('beforeend', '<dialog open>do usuário</dialog>');

    expect(await new LinkedInPostWindow(WAITS).open()).toBe(false);
    expect([site.published, document.querySelectorAll('dialog').length]).toEqual([[], 1]);
  });
});
