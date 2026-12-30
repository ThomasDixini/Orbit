import { createServer, IncomingMessage, Server } from 'node:http';
import { AddressInfo } from 'node:net';

/** What Orbit streams for a post: two versions and one question. */
const DRAFTS = {
  versions: [
    { angle: 'a trava', text: 'Linha um.\n\nLinha dois.', card: { title: 'Trava', points: ['a'] } },
    { angle: 'a causa', text: 'Outra.', card: { title: 'Causa', points: ['b', 'c'] } },
  ],
  questions: ['Qual foi a causa?'],
};

/**
 * Orbit's API: it knows no job, writes always the same post and keeps what it is told. Like the real one, it sends
 * no CORS headers.
 */
export class FakeOrbit {
  readonly calls: string[] = [];
  private readonly server: Server = createServer((request, response) => {
    void bodyOf(request).then((body) => {
      if (request.method !== 'GET') this.calls.push(`${request.method} ${request.url} ${body}`);
      response.end(request.url?.endsWith('/post-drafts') ? streamed(DRAFTS) : '[]');
    });
  });

  /** Starts on a free port and answers its address. */
  async start(): Promise<string> {
    await new Promise<void>((resolve) => this.server.listen(0, 'localhost', resolve));
    return `http://localhost:${(this.server.address() as AddressInfo).port}`;
  }

  stop(): void {
    this.server.closeAllConnections();
    this.server.close();
  }
}

function streamed(answer: object): string {
  return `event: waiting\ndata: {}\n\nevent: done\ndata: ${JSON.stringify(answer)}\n\n`;
}

async function bodyOf(request: IncomingMessage): Promise<string> {
  const parts: Buffer[] = [];
  for await (const part of request) parts.push(part as Buffer);
  return Buffer.concat(parts).toString('utf-8');
}
