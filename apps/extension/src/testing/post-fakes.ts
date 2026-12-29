import { PostWindow, PostWriter, Written } from '../application/post-ports';
import { PostBrief, PostDrafts, PostIdea } from '../domain/post';

export const DRAFTS: PostDrafts = {
  versions: [
    { angle: 'a trava', text: 'Texto um', card: { title: 'Um', points: ['a', 'b'] } },
    { angle: 'a causa', text: 'Texto dois', card: { title: 'Dois', points: ['c'] } },
  ],
  questions: ['Qual foi a causa?'],
};

export const IDEA: PostIdea = {
  subject: 'Vazou segredo do CI',
  why: 'Todo time usa CI',
  style: 'news',
  link: 'https://redis.io/blog',
};

/** The site's window, which may fail at one step. */
export class FakePostWindow implements PostWindow {
  readonly steps: string[] = [];

  constructor(private readonly failsAt?: string) {}

  open = (): Promise<boolean> => this.step('open');
  write = (): Promise<boolean> => this.step('write');
  attach = (): Promise<boolean> => this.step('attach');
  schedule = (): Promise<boolean> => this.step('schedule');
  send = (): Promise<boolean> => this.step('send');

  private step(name: string): Promise<boolean> {
    this.steps.push(name);
    return Promise.resolve(name !== this.failsAt);
  }
}

/** A writer that answers at once, with what the spec tells it to. */
export class FakePostWriter implements PostWriter {
  readonly briefs: PostBrief[] = [];
  drafts: Written<PostDrafts> = { value: DRAFTS };
  ideas: Written<readonly PostIdea[]> = { value: [IDEA] };

  async write(brief: PostBrief): Promise<Written<PostDrafts>> {
    this.briefs.push(brief);
    return this.drafts;
  }

  async suggest(): Promise<Written<readonly PostIdea[]>> {
    return this.ideas;
  }
}

/** A canvas pen that writes nothing: jsdom has none. Each letter is half as wide as it is tall. */
export class FakePen {
  readonly written: { readonly text: string; readonly top: number; readonly size: number }[] = [];
  font = '';
  fillStyle = '';
  textBaseline = '';
  readonly fillRect = (): void => undefined;

  /** Puts a new one behind every canvas. */
  static install(): FakePen {
    const pen = new FakePen();
    HTMLCanvasElement.prototype.getContext = (() => pen) as never;
    HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,Y2FyZA==';
    return pen;
  }

  measureText(text: string): { width: number } {
    return { width: text.length * this.size() * 0.5 };
  }

  fillText(text: string, _left: number, top: number): void {
    this.written.push({ text, top, size: this.size() });
  }

  private size(): number {
    return Number.parseFloat(this.font.split(' ').find((part) => part.endsWith('px')) ?? '');
  }
}
