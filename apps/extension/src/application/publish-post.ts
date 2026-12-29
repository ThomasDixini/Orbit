import { ReadyPost } from '../domain/post';
import { PostWindow } from './post-ports';

export type PublishStep = 'open' | 'write' | 'attach' | 'schedule';

/** How it ended. `stuck` and `filled` leave the site's window open, for the user to go on by hand. */
export type PublishOutcome =
  | { readonly kind: 'published' | 'scheduled' | 'filled' | 'unconfirmed' }
  | { readonly kind: 'stuck'; readonly at: PublishStep };

/** Takes an approved post to the site. Nothing goes out unless every step before was seen done. */
export class PublishPost {
  /** `remember` keeps the text of what went out. */
  constructor(
    private readonly window: PostWindow,
    private readonly remember: (text: string) => Promise<void>,
  ) {}

  /** @example await publishPost.execute({ text: 'Deadlock...', send: true }) // { kind: 'published' } */
  async execute(post: ReadyPost): Promise<PublishOutcome> {
    const at = await this.fill(post);
    if (at !== undefined) return { kind: 'stuck', at };
    if (!post.send) return { kind: 'filled' };
    if (!(await this.window.send())) return { kind: 'unconfirmed' };
    await this.remember(post.text);
    return { kind: post.on === undefined ? 'published' : 'scheduled' };
  }

  /** Answers the step that did not work, if any. */
  private async fill({ text, image, on }: ReadyPost): Promise<PublishStep | undefined> {
    if (!(await this.window.open())) return 'open';
    if (!(await this.window.write(text))) return 'write';
    if (image !== undefined && !(await this.window.attach(image))) return 'attach';
    if (on !== undefined && !(await this.window.schedule(on))) return 'schedule';
    return undefined;
  }
}
