import { SentApplication } from './application/record-applications';

/** What the pages of the extension ask the background to do. */
export type ExtensionMessage =
  | { readonly kind: 'record'; readonly application: SentApplication }
  | { readonly kind: 'flush' }
  | { readonly kind: 'openOptions' };
