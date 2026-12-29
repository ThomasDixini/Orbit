import { PostAuthor } from './post';

/**
 * Reads the file that tells who signs the posts.
 * @example importAuthor('{"facts":"Backend desde 2022.","neverMention":["Acme"],"recentPosts":[]}')
 */
export function importAuthor(written: string): PostAuthor {
  const file = JSON.parse(written) as Partial<PostAuthor> | null;
  const { facts, neverMention = [], recentPosts = [] } = file ?? {};
  if (typeof facts === 'string' && isTexts(neverMention) && isTexts(recentPosts)) {
    return { facts, neverMention, recentPosts };
  }
  throw new Error(
    `Expected a JSON file with "facts" and lists of texts, received "${written.slice(0, 40)}"`,
  );
}

function isTexts(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}
