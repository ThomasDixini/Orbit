import { PostWriter, WriterFailure, WriterProblem, Written } from '../../application/post-ports';
import { PostAuthor, PostBrief, PostDrafts, PostIdea } from '../../domain/post';
import { eventsOf } from './event-stream';
import { callOrbit, OrbitAccess } from './orbit-api';

const REFUSALS: Readonly<Record<number, WriterProblem>> = {
  401: 'badToken',
  403: 'badToken',
  404: 'outdated',
  405: 'outdated',
  429: 'busy',
};

/** Orbit's post writer, over its API. */
export class HttpPostWriter implements PostWriter {
  /**
   * `stayAwake` runs at every sign of life from Orbit: the browser ends a background that waits half a minute
   * without using the extension's own API.
   */
  constructor(
    private readonly access: () => Promise<OrbitAccess>,
    private readonly author: () => Promise<PostAuthor>,
    private readonly stayAwake: () => unknown,
  ) {}

  async write(brief: PostBrief): Promise<Written<PostDrafts>> {
    return this.ask('/post-drafts', { ...brief, author: await this.author() });
  }

  async suggest(): Promise<Written<readonly PostIdea[]>> {
    const answer = await this.ask<{ ideas: PostIdea[] }>('/post-ideas', await this.author());
    return 'value' in answer ? { value: answer.value.ideas } : answer;
  }

  private async ask<T>(path: string, body: object): Promise<Written<T>> {
    try {
      const response = await callOrbit(await this.access(), 'POST', path, body);
      return response.ok ? await this.follow<T>(response) : await refusalOf(response);
    } catch (error) {
      return { problem: 'unreachable', detail: String(error) };
    }
  }

  private async follow<T>(response: Response): Promise<Written<T>> {
    for await (const { name, data } of eventsOf(response)) {
      this.stayAwake();
      if (name === 'done') return { value: JSON.parse(data) as T };
      if (name === 'failed') return JSON.parse(data) as WriterFailure;
    }
    return { problem: 'unreachable', detail: 'Expected an answer, received only the beginning' };
  }
}

async function refusalOf(response: Response): Promise<WriterFailure> {
  const told = (await response.json().catch(() => ({}))) as { readonly detail?: string };
  const detail = told.detail ?? String(response.status);
  return { problem: REFUSALS[response.status] ?? 'refused', detail };
}
