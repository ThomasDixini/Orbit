import { createServer, IncomingMessage, Server } from 'node:http';
import { AddressInfo } from 'node:net';

/** Orbit's job API, which knows no job and keeps what it is told. Like the real one, it sends no CORS headers. */
export class FakeOrbit {
  readonly calls: string[] = [];
  private readonly server: Server = createServer((request, response) => {
    void bodyOf(request).then((body) => {
      if (request.method !== 'GET') this.calls.push(`${request.method} ${request.url} ${body}`);
      response.end('[]');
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

async function bodyOf(request: IncomingMessage): Promise<string> {
  const parts: Buffer[] = [];
  for await (const part of request) parts.push(part as Buffer);
  return Buffer.concat(parts).toString('utf-8');
}
