import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PublishPost } from '../application/publish-post';
import { ReadyPost } from '../domain/post';
import { FakeChrome } from '../testing/fake-chrome';
import { DRAFTS, FakePen, FakePostWindow, FakePostWriter } from '../testing/post-fakes';
import { PostStudio } from './post-studio';

/** Keeps the posts it is given instead of taking them to the site. */
class SpyPublisher extends PublishPost {
  readonly posts: ReadyPost[] = [];

  override execute(post: ReadyPost) {
    this.posts.push(post);
    return super.execute(post);
  }
}

let writer: FakePostWriter;
let publisher: SpyPublisher;
let picked: string | undefined;
let opened: number;
const root = () => document.querySelector('#orbit-post-panel')!.shadowRoot!;
const part = <T extends HTMLElement = HTMLInputElement>(id: string) =>
  root().getElementById(id) as T;
const status = () => part('status').textContent;
const says = (message: string) => vi.waitFor(() => expect(status()).toBe(message));

function start(failsAt?: string): PostStudio {
  document.body.replaceChildren();
  publisher = new SpyPublisher(new FakePostWindow(failsAt), async () => undefined);
  return new PostStudio({
    writer,
    publisher,
    picker: { pickPost: async () => picked },
    openOptions: () => (opened += 1),
    explain: (error) => `explained ${String(error)}`,
  });
}

async function write(subject = 'Deadlock'): Promise<void> {
  part('subject').value = subject;
  part('write').click();
  await says('writtenWithQuestions');
}

function choose(id: string, value: string): void {
  part(id).value = value;
  part(id).dispatchEvent(new Event('change'));
}

beforeEach(() => {
  FakeChrome.install();
  FakePen.install();
  writer = new FakePostWriter();
  picked = 'Um post do feed';
  opened = 0;
  start();
});

describe('PostStudio', () => {
  it('opens and closes the panel and the options', () => {
    part('open').click();
    expect(part('studio').hidden).toBe(false);
    part('options').click();
    part('close').click();

    expect([part('studio').hidden, part('open').hidden, opened]).toEqual([true, false, 1]);
  });

  it('asks for a subject before writing', () => {
    part('write').click();

    expect([status(), writer.briefs]).toEqual(['noSubject', []]);
  });

  it('shows the versions and the questions', async () => {
    choose('style', 'list');
    await write('Deadlock https://redis.io/blog');

    expect(writer.briefs).toEqual([
      { subject: 'Deadlock', style: 'list', source: '', link: 'https://redis.io/blog' },
    ]);
    expect(part('questions').textContent).toBe('Qual foi a causa?');
    expect(part('text').value).toBe('Texto um');
    expect(part('versions').children).toHaveLength(2);
  });

  it('keeps the edits of each version and publishes the one on the screen', async () => {
    await write();
    const [first, second] = [...part('versions').children] as HTMLElement[];
    part('text').value = 'Texto um, mudado';
    part('text').dispatchEvent(new Event('input'));

    second.click();
    expect(part('text').value).toBe('Texto dois');
    first.click();
    part('publish').click();
    await says('post_published');

    expect(publisher.posts).toEqual([{ text: 'Texto um, mudado', send: true }]);
    expect([part('result').hidden, part('subject').value]).toEqual([true, '']);
  });

  it('takes the card of the version, a day to publish and leaves the last click to the user', async () => {
    await write();
    choose('image', 'card');
    part('later').checked = true;
    part('later').dispatchEvent(new Event('change'));
    expect(part('publish').textContent).toBe('schedule');
    part('when').value = '2099-01-05T09:07';

    part('fill').click();
    await says('post_filled');

    expect(publisher.posts[0]).toMatchObject({ send: false, on: new Date(2099, 0, 5, 9, 7) });
    expect(publisher.posts[0].image).toMatchObject({ fileName: 'post.png' });
    expect(part('result').hidden).toBe(false);
  });

  it('takes a picture of the user', async () => {
    await write();
    choose('image', 'file');
    part('publish').click();
    await says('noImage');

    const file = new File(['x'], 'foto.png', { type: 'image/png' });
    Object.defineProperty(part('file'), 'files', { value: [file] });
    part('publish').click();
    await says('post_published');

    expect(publisher.posts[0].image).toEqual({
      fileName: 'foto.png',
      type: 'image/png',
      base64: btoa('x'),
    });
  });

  it.each([
    ['', 'badLength'],
    ['x'.repeat(3001), 'badLength'],
  ])('does not publish a text LinkedIn would refuse', async (text, message) => {
    await write();
    part('text').value = text;
    part('text').dispatchEvent(new Event('input'));

    part('publish').click();

    await says(message);
    expect(publisher.posts).toEqual([]);
  });

  it.each(['', '2020-01-01T10:00'])('does not schedule for "%s"', async (when) => {
    await write();
    part('later').checked = true;
    part('when').value = when;

    part('publish').click();

    await says('badMoment');
  });

  it('turns an idea into the subject, with its page and its style', async () => {
    part('suggest').click();
    await says('suggested');

    part('ideas').querySelector('button')!.click();

    expect(part('subject').value).toBe('Vazou segredo do CI\nhttps://redis.io/blog');
    expect([part('style').value, part('ideas').children.length]).toEqual(['news', 0]);
  });

  it('writes about a post of the feed, even with nothing typed, until it is dropped', async () => {
    part('pick').click();
    await says('picked');
    expect(part('sourceText').textContent).toContain('Um post do feed');
    part('write').click();
    await says('writtenWithQuestions');

    expect(writer.briefs[0]).toMatchObject({ subject: 'reactSubject', source: 'Um post do feed' });
    part('dropSource').click();
    expect(part('source').hidden).toBe(true);
  });

  it('says when no post was picked', async () => {
    picked = undefined;

    part('pick').click();

    await says('pickedNone');
  });

  it('explains why nothing was written and lets the user try again', async () => {
    writer.drafts = { problem: 'signedOut', detail: 'Not logged in' };
    writer.ideas = { problem: 'busy', detail: '429' };
    part('subject').value = 'Deadlock';
    part('write').click();
    await says('writer_signedOut Not logged in');

    part('suggest').click();

    await says('writer_busy 429');
    await vi.waitFor(() => expect(part<HTMLButtonElement>('write').disabled).toBe(false));
  });

  it('explains an error of the extension itself', async () => {
    writer.suggest = () => Promise.reject(new Error('gone'));

    part('suggest').click();

    await says('explained Error: gone');
  });

  it('goes into the window that got stuck, and comes back when that closes', async () => {
    const studio = start('write');
    await write();
    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    document.body.append(dialog);

    part('publish').click();
    await says('stuck_write');
    expect(dialog.querySelector('#orbit-post-panel')).not.toBeNull();
    dialog.removeAttribute('open');
    studio.panel.show(true);

    expect(document.querySelector('body > #orbit-post-panel')).not.toBeNull();
    expect(part('text').value).toBe(DRAFTS.versions[0].text);
  });

  it('keeps what is typed away from the shortcuts of LinkedIn', () => {
    const heard = vi.fn();
    document.addEventListener('keydown', heard, { once: true });

    part('subject').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'j', bubbles: true, composed: true }),
    );

    expect(heard).not.toHaveBeenCalled();
  });
});
