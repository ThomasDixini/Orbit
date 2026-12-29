import { describe, expect, it } from 'vitest';
import { FakePostWindow } from '../testing/post-fakes';
import { PublishPost } from './publish-post';

const IMAGE = { fileName: 'post.png', type: 'image/png', base64: '' };
const ON = new Date(2027, 0, 5, 9, 7);

function publisher(window: FakePostWindow) {
  const remembered: string[] = [];
  return {
    remembered,
    publish: new PublishPost(window, async (text) => void remembered.push(text)),
  };
}

describe('PublishPost', () => {
  it('publishes a text and remembers it', async () => {
    const window = new FakePostWindow();
    const { publish, remembered } = publisher(window);

    expect(await publish.execute({ text: 'Deadlock', send: true })).toEqual({ kind: 'published' });
    expect(window.steps).toEqual(['open', 'write', 'send']);
    expect(remembered).toEqual(['Deadlock']);
  });

  it('attaches and schedules before it sends', async () => {
    const window = new FakePostWindow();

    const outcome = await publisher(window).publish.execute({
      text: 'Deadlock',
      image: IMAGE,
      on: ON,
      send: true,
    });

    expect(outcome).toEqual({ kind: 'scheduled' });
    expect(window.steps).toEqual(['open', 'write', 'attach', 'schedule', 'send']);
  });

  it('only fills the window when asked to', async () => {
    const window = new FakePostWindow();
    const { publish, remembered } = publisher(window);

    expect(await publish.execute({ text: 'Deadlock', send: false })).toEqual({ kind: 'filled' });
    expect([window.steps, remembered]).toEqual([['open', 'write'], []]);
  });

  it.each(['open', 'write', 'attach', 'schedule'] as const)(
    'sends nothing when it gets stuck at %s',
    async (step) => {
      const window = new FakePostWindow(step);
      const post = { text: 'Deadlock', image: IMAGE, on: ON, send: true };

      expect(await publisher(window).publish.execute(post)).toEqual({ kind: 'stuck', at: step });
      expect(window.steps).not.toContain('send');
    },
  );

  it('does not take a post the site did not confirm for published', async () => {
    const { publish, remembered } = publisher(new FakePostWindow('send'));

    expect(await publish.execute({ text: 'Deadlock', send: true })).toEqual({
      kind: 'unconfirmed',
    });
    expect(remembered).toEqual([]);
  });
});
