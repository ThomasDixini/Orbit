/** One event of a `text/event-stream` answer. */
export interface ServerEvent {
  readonly name: string;
  readonly data: string;
}

/**
 * The events of an answer, each as soon as it arrives.
 * @example for await (const { name } of eventsOf(response)) console.log(name) // 'waiting'
 */
export async function* eventsOf(response: Response): AsyncGenerator<ServerEvent> {
  const reader = response.body?.getReader();
  const decoder = new TextDecoder();
  let received = '';
  for (;;) {
    const part = await reader?.read();
    if (part?.value === undefined) return;
    received += decoder.decode(part.value, { stream: true });
    const events = received.split('\n\n');
    received = events.pop() ?? '';
    yield* events.map(parse);
  }
}

function parse(event: string): ServerEvent {
  const field = (name: string) =>
    event
      .split('\n')
      .filter((line) => line.startsWith(`${name}: `))
      .map((line) => line.slice(name.length + 2))
      .join('\n');
  return { name: field('event'), data: field('data') };
}
