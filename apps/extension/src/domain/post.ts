import { PageFile } from './page-file';

/** LinkedIn takes no longer post. */
export const MAX_POST_LENGTH = 3000;
const REMEMBERED_POSTS = 20;
const OPENING_LENGTH = 200;

/** How a post tells its subject; Orbit knows the same names. */
export const POST_STYLES = ['behindTheScenes', 'news', 'list'] as const;
export type PostStyle = (typeof POST_STYLES)[number];

/** The few words of the image that goes with a post. */
export interface PostCard {
  readonly title: string;
  readonly points: readonly string[];
}

export interface PostVersion {
  /** What sets it apart from the other versions. */
  readonly angle: string;
  readonly text: string;
  readonly card: PostCard;
}

/** The versions to choose from, and what the user could tell to make them better. */
export interface PostDrafts {
  readonly versions: readonly PostVersion[];
  readonly questions: readonly string[];
}

export interface PostIdea {
  readonly subject: string;
  readonly why: string;
  readonly style: PostStyle;
  /** The page of a news idea; empty for the others. */
  readonly link: string;
}

/** Who signs the posts: what is known about them, the names they never want in one and how the last ones began. */
export interface PostAuthor {
  readonly facts: string;
  readonly neverMention: readonly string[];
  readonly recentPosts: readonly string[];
}

export const UNKNOWN_AUTHOR: PostAuthor = { facts: '', neverMention: [], recentPosts: [] };

/** What the user asks for. */
export interface PostBrief {
  readonly subject: string;
  readonly style: PostStyle;
  /** The text of the post the user is reacting to; empty when there is none. */
  readonly source: string;
  /** The page of the news; empty when there is none. */
  readonly link: string;
}

/** A post as the user approved it. */
export interface ReadyPost {
  readonly text: string;
  readonly image?: PageFile;
  /** When LinkedIn should publish it; at once when left out. */
  readonly on?: Date;
  /** False to only fill LinkedIn's window and leave the last click to the user. */
  readonly send: boolean;
}

/**
 * Reads what the user typed: a link in it is the page of the news.
 * @example briefOf('Vazou segredo do CI https://redis.io/blog', 'news', '').link // 'https://redis.io/blog'
 */
export function briefOf(typed: string, style: PostStyle, source: string): PostBrief {
  const link = /https:\/\/[^\s<>"]+/.exec(typed)?.[0] ?? '';
  const subject = typed.replace(link, '').trim();
  return { subject: subject || typed.trim(), style, source, link };
}

/**
 * Remembers how a published post began, so the next ones do not repeat it.
 * @example withPublished(UNKNOWN_AUTHOR, 'Deadlock...').recentPosts // ['Deadlock...']
 */
export function withPublished(author: PostAuthor, text: string): PostAuthor {
  const recentPosts = [...author.recentPosts, text.slice(0, OPENING_LENGTH)];
  return { ...author, recentPosts: recentPosts.slice(-REMEMBERED_POSTS) };
}
