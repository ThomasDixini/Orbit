import { describe, expect, it } from 'vitest';
import { briefOf, UNKNOWN_AUTHOR, withPublished } from './post';

describe('briefOf', () => {
  it('takes a link in what was typed as the page of the news', () => {
    expect(briefOf('Vazou segredo\nhttps://redis.io/blog', 'news', '')).toEqual({
      subject: 'Vazou segredo',
      style: 'news',
      source: '',
      link: 'https://redis.io/blog',
    });
  });

  it('keeps a link typed alone as the subject too, since a post needs one', () => {
    expect(briefOf('https://redis.io/blog', 'news', '').subject).toBe('https://redis.io/blog');
  });

  it('has no link when none was typed', () => {
    expect(briefOf(' Um deadlock ', 'list', 'Outro post')).toEqual({
      subject: 'Um deadlock',
      style: 'list',
      source: 'Outro post',
      link: '',
    });
  });
});

describe('withPublished', () => {
  it('remembers how the last 20 posts began', () => {
    const author = Array.from({ length: 21 }, (_, index) => `${index} ${'x'.repeat(300)}`).reduce(
      withPublished,
      UNKNOWN_AUTHOR,
    );

    expect(author.recentPosts).toHaveLength(20);
    expect(author.recentPosts[0]).toMatch(/^1 x+$/);
    expect(author.recentPosts[0]).toHaveLength(200);
  });
});
