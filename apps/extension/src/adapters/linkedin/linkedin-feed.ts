const POST = '[componentkey^="update-card-focus"]';
const POST_TEXT = '[data-testid="expandable-text-box"]';
const READ_MORE = /\s*…\s*(mais|more)$/i;
const MARK = '3px solid #38bdf8';

/** The user's LinkedIn feed. */
export class LinkedInFeed {
  private stopPicking: () => void = () => undefined;

  /**
   * Waits for the user to click a post and answers its text; undefined when they press Esc or start over. The
   * click only picks: LinkedIn does not get it.
   */
  pickPost(): Promise<string | undefined> {
    this.stopPicking();
    return new Promise((resolve) => {
      const listening = new AbortController();
      const end = (text?: string) => {
        listening.abort();
        mark(undefined);
        resolve(text);
      };
      this.stopPicking = () => end();
      listen(listening.signal, end);
    });
  }
}

function listen(signal: AbortSignal, end: (text?: string) => void): void {
  const options = { capture: true, signal };
  document.addEventListener('mouseover', (event) => mark(postAt(event)), options);
  document.addEventListener('keydown', (event) => event.key === 'Escape' && end(), options);
  document.addEventListener(
    'click',
    (event) => {
      const post = postAt(event);
      if (post === undefined) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      end(textOfPost(post));
    },
    options,
  );
}

function postAt(event: Event): HTMLElement | undefined {
  const post = (event.target as Element).closest<HTMLElement>(POST);
  return post?.querySelector(POST_TEXT) ? post : undefined;
}

/** Shows which post a click would pick. */
function mark(post: HTMLElement | undefined): void {
  document.querySelectorAll<HTMLElement>(POST).forEach((other) => {
    other.style.outline = other === post ? MARK : '';
  });
}

function textOfPost(post: HTMLElement): string {
  const text = post.querySelector<HTMLElement>(POST_TEXT);
  // innerText keeps the line breaks; jsdom does not have it.
  return (text?.innerText ?? text?.textContent ?? '').replace(READ_MORE, '').trim();
}
