import { PageFile } from '../domain/page-file';
import { PostBrief, PostDrafts, PostIdea } from '../domain/post';

/** Why there is no text; the last five are Orbit's own names. */
export type WriterProblem =
  | 'unreachable'
  | 'badToken'
  | 'outdated'
  | 'busy'
  | 'refused'
  | 'notInstalled'
  | 'signedOut'
  | 'tookTooLong'
  | 'nothingUsable'
  | 'failed';

export interface WriterFailure {
  readonly problem: WriterProblem;
  readonly detail: string;
}

/** An answer, or why there is none: a message between the parts of an extension cannot carry an error. */
export type Written<T> = { readonly value: T } | WriterFailure;

/** Whoever writes the posts. */
export interface PostWriter {
  write(brief: PostBrief): Promise<Written<PostDrafts>>;
  /** Subjects for a next post, from the news and from what the user lived. */
  suggest(): Promise<Written<readonly PostIdea[]>>;
}

/** The site's window to write a post. Each step answers whether the window shows it was done. */
export interface PostWindow {
  /** Opens it; false when it did not open or one was already open, which may hold something of the user. */
  open(): Promise<boolean>;
  write(text: string): Promise<boolean>;
  attach(image: PageFile): Promise<boolean>;
  schedule(on: Date): Promise<boolean>;
  /** Clicks the last button; answers whether the site took the post. */
  send(): Promise<boolean>;
}
