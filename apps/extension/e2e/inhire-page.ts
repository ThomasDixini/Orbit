import { FakeInHire } from '../src/testing/fake-inhire';

// The page is closed once the application is over, so it tells the test what it was sent.
export const site = new FakeInHire({
  onSent: (answers) => void fetch('/sent', { method: 'POST', body: JSON.stringify(answers) }),
});
