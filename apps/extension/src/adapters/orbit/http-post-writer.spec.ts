import { beforeEach, describe, expect, it, vi } from 'vitest';
import { briefOf } from '../../domain/post';
import { DRAFTS, IDEA } from '../../testing/post-fakes';
import { HttpPostWriter } from './http-post-writer';

const AUTHOR = { facts: 'Backend.', neverMention: ['Acme'], recentPosts: [] };

/** Orbit's answer to one request, sent in pieces the way a network cuts them. */
class FakeOrbitServer {
  readonly calls: { url: string; body: unknown }[] = [];
  status = 200;
  pieces: readonly string[] = [];

  readonly fetch = async (url: string, init: RequestInit): Promise<Response> => {
    this.calls.push({ url, body: JSON.parse(init.body as string) });
    const encoder = new TextEncoder();
    const body = new ReadableStream({
      start: (stream) => {
        this.pieces.forEach((piece) => stream.enqueue(encoder.encode(piece)));
        stream.close();
      },
    });
    return new Response(body, { status: this.status });
  };
}

let server: FakeOrbitServer;
let signs: number;
const writer = new HttpPostWriter(
  async () => ({ address: 'http://localhost:5050', token: 'test' }),
  async () => AUTHOR,
  () => (signs += 1),
);
const write = () => writer.write(briefOf('Deadlock', 'list', ''));

beforeEach(() => {
  server = new FakeOrbitServer();
  signs = 0;
  vi.stubGlobal('fetch', server.fetch);
});

describe('HttpPostWriter', () => {
  it('sends who signs and waits for the versions, showing it is awake', async () => {
    const done = `event: done\ndata: ${JSON.stringify(DRAFTS)}\n\n`;
    server.pieces = ['event: waiting\nda', 'ta: {}\n\nevent: waiting\ndata: {}\n\n', done];

    expect(await write()).toEqual({ value: DRAFTS });
    expect(signs).toBe(3);
    expect(server.calls).toEqual([
      {
        url: 'http://localhost:5050/api/post-drafts',
        body: { subject: 'Deadlock', style: 'list', source: '', link: '', author: AUTHOR },
      },
    ]);
  });

  it('brings the ideas', async () => {
    server.pieces = [`event: done\ndata: ${JSON.stringify({ ideas: [IDEA] })}\n\n`];

    expect(await writer.suggest()).toEqual({ value: [IDEA] });
    expect(server.calls[0]).toEqual({ url: 'http://localhost:5050/api/post-ideas', body: AUTHOR });
  });

  it('passes on why nothing was written', async () => {
    const failure = { problem: 'signedOut', detail: 'Not logged in' };
    server.pieces = [`event: failed\ndata: ${JSON.stringify(failure)}\n\n`];

    expect(await write()).toEqual(failure);
    expect(await writer.suggest()).toEqual(failure);
  });

  it.each([
    [400, '{"detail":"Expected the subject"}', 'refused', 'Expected the subject'],
    [401, '', 'badToken', '401'],
    [404, '', 'outdated', '404'],
    [429, '', 'busy', '429'],
  ])('explains a refusal with status %i', async (status, answer, problem, detail) => {
    server.status = status;
    server.pieces = [answer];

    expect(await write()).toEqual({ problem, detail });
  });

  it('says that Orbit is out of reach when it does not answer or stops halfway', async () => {
    server.pieces = ['event: waiting\ndata: {}\n\n'];
    expect(await write()).toMatchObject({ problem: 'unreachable' });

    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));

    expect(await write()).toMatchObject({ detail: 'TypeError: Failed to fetch' });
  });
});
