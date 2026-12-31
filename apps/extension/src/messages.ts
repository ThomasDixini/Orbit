import { SentApplication } from './application/record-applications';
import { JobCard, Outcome } from './domain/outcome';
import { PostBrief } from './domain/post';

/** What the pages of the extension ask the background to do. */
export type ExtensionMessage =
  | { readonly kind: 'record'; readonly application: SentApplication }
  | { readonly kind: 'flush' }
  | { readonly kind: 'writePost'; readonly brief: PostBrief }
  | { readonly kind: 'suggestPosts' }
  | { readonly kind: 'openOptions' }
  | { readonly kind: 'followLink'; readonly address: string }
  /** The list asks for a job to be applied to on the page of its company. */
  | { readonly kind: 'beginErrand'; readonly job: JobCard; readonly presetId: string }
  | { readonly kind: 'errandNews'; readonly stopping: boolean }
  /** The page of a job: what it is there for, that it is alive, and how it ended. */
  | { readonly kind: 'myErrand' }
  | { readonly kind: 'adoptErrand'; readonly job: JobCard; readonly presetId: string }
  | { readonly kind: 'describeErrand'; readonly job: JobCard }
  | { readonly kind: 'beat'; readonly sending: boolean }
  | { readonly kind: 'endErrand'; readonly outcome: Outcome };
