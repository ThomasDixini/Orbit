import { FakeLinkedInFeed } from '../src/testing/fake-linkedin-feed';

declare global {
  interface Window {
    feed: FakeLinkedInFeed;
  }
}

window.feed = new FakeLinkedInFeed(['Revisão de código por humanos acaba em 2027.', 'Outro post.']);
