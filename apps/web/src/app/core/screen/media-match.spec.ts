import { TestBed } from '@angular/core/testing';
import { mediaMatch } from './media-match';

/** A media query list whose answer the test can change. */
class FakeMediaQueryList {
  private listener: ((event: { matches: boolean }) => void) | undefined;

  constructor(public matches: boolean) {}

  addEventListener(_: string, listener: (event: { matches: boolean }) => void): void {
    this.listener = listener;
  }

  removeEventListener(): void {
    this.listener = undefined;
  }

  change(matches: boolean): void {
    this.listener?.({ matches });
  }
}

describe('mediaMatch', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads the query and follows its changes', () => {
    const list = new FakeMediaQueryList(true);
    vi.stubGlobal('matchMedia', () => list);
    const matches = TestBed.runInInjectionContext(() => mediaMatch('(max-width: 599px)'));
    const before = matches();

    list.change(false);

    expect([before, matches()]).toEqual([true, false]);
  });

  it('is false where the browser has no media queries', () => {
    vi.stubGlobal('matchMedia', undefined);

    const matches = TestBed.runInInjectionContext(() => mediaMatch('(max-width: 599px)'));

    expect(matches()).toBe(false);
  });
});
