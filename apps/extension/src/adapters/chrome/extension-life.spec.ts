import { describe, expect, it, vi } from 'vitest';
import { FakeChrome } from '../../testing/fake-chrome';
import { wasReplaced } from './extension-life';

describe('wasReplaced', () => {
  it('is false while the extension that opened the page still runs', () => {
    FakeChrome.install();

    expect(wasReplaced()).toBe(false);
  });

  it('is true once the browser took its identity away', () => {
    delete FakeChrome.install().runtime.id;

    expect(wasReplaced()).toBe(true);
  });

  it('is true once the browser took the whole runtime away', () => {
    vi.stubGlobal('chrome', {});

    expect(wasReplaced()).toBe(true);
  });
});
