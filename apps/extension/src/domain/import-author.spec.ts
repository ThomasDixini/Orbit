import { describe, expect, it } from 'vitest';
import { importAuthor } from './import-author';

describe('importAuthor', () => {
  it('reads who signs the posts; the lists may be left out', () => {
    expect(importAuthor('{"facts":"Backend.","neverMention":["Acme"]}')).toEqual({
      facts: 'Backend.',
      neverMention: ['Acme'],
      recentPosts: [],
    });
  });

  it.each(['null', '{}', '{"facts":1}', '{"facts":"","neverMention":"Acme"}'])(
    'refuses %s, quoting it',
    (written) => {
      expect(() => importAuthor(written)).toThrow(written);
    },
  );
});
