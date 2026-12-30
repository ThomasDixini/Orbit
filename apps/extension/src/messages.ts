import { SentApplication } from './application/record-applications';
import { PostBrief } from './domain/post';

/** What the pages of the extension ask the background to do. */
export type ExtensionMessage =
  | { readonly kind: 'record'; readonly application: SentApplication }
  | { readonly kind: 'flush' }
  | { readonly kind: 'writePost'; readonly brief: PostBrief }
  | { readonly kind: 'suggestPosts' }
  | { readonly kind: 'openOptions' };
