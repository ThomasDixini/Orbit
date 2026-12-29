import { describe, expect, it } from 'vitest';
import { FakeLinkedInFeed } from '../../testing/fake-linkedin-feed';
import { LinkedInFeed } from './linkedin-feed';

const text = (index: number) =>
  document.querySelectorAll<HTMLElement>('[data-testid=expandable-text-box]')[index];
const outline = () => document.querySelector<HTMLElement>('[role=listitem]')!.style.outline;

describe('LinkedInFeed', () => {
  it('answers the text of the post the user clicks, without the site seeing the click', async () => {
    const site = new FakeLinkedInFeed(['Um post', 'Outro post\n… mais']);
    const picked = new LinkedInFeed().pickPost();

    text(1).click();

    expect(await picked).toBe('Outro post');
    expect(site.postClicks).toBe(0);
    text(1).click();
    expect(site.postClicks).toBe(1);
  });

  it('shows the post under the mouse only while picking', async () => {
    new FakeLinkedInFeed(['Um post']);
    const picked = new LinkedInFeed().pickPost();

    text(0).dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    const during = outline();
    text(0).click();
    await picked;

    expect([during !== '', outline()]).toEqual([true, '']);
  });

  it('gives up on Esc and when it starts over', async () => {
    new FakeLinkedInFeed(['Um post']);
    const feed = new LinkedInFeed();
    const first = feed.pickPost();
    const second = feed.pickPost();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect([await first, await second]).toEqual([undefined, undefined]);
  });
});
