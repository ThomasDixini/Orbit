import { PostWriter, WriterFailure, Written } from '../application/post-ports';
import { PublishOutcome, PublishPost } from '../application/publish-post';
import { briefOf, PostStyle, ReadyPost } from '../domain/post';
import { PostPanel } from './post-panel';
import { text } from './texts';

/** Lets the user point at a post of the feed. */
export interface SourcePicker {
  pickPost(): Promise<string | undefined>;
}

/** What the studio works with, and how it explains an error of its own. */
export interface StudioTools {
  readonly writer: PostWriter;
  readonly publisher: PublishPost;
  readonly picker: SourcePicker;
  readonly openOptions: () => void;
  readonly explain: (error: unknown) => string;
}

/** Runs what the user asks for in the post panel, one thing at a time, and always says how it ended. */
export class PostStudio {
  readonly panel: PostPanel;
  private source = '';

  constructor(private readonly tools: StudioTools) {
    this.panel = new PostPanel({
      write: (typed, style) => void this.write(typed, style),
      suggest: () => void this.suggest(),
      pickSource: () => void this.pickSource(),
      dropSource: () => this.use(''),
      publish: (post) => void this.publish(post),
      openOptions: tools.openOptions,
    });
  }

  private async write(typed: string, style: PostStyle): Promise<void> {
    const subject = typed || (this.source && text('reactSubject'));
    if (subject === '') return this.panel.say(text('noSubject'));
    await this.during('writing', async () => {
      const written = await this.tools.writer.write(briefOf(subject, style, this.source));
      return this.told(written, (drafts) => {
        this.panel.offerDrafts(drafts);
        return text(drafts.questions.length > 0 ? 'writtenWithQuestions' : 'written');
      });
    });
  }

  private async suggest(): Promise<void> {
    await this.during('suggesting', async () =>
      this.told(await this.tools.writer.suggest(), (ideas) => {
        this.panel.offerIdeas(ideas);
        return text('suggested');
      }),
    );
  }

  private async pickSource(): Promise<void> {
    this.panel.say(text('picking'));
    const picked = await this.tools.picker.pickPost();
    if (picked !== undefined) this.use(picked);
    this.panel.say(text(picked === undefined ? 'pickedNone' : 'picked'));
  }

  private use(source: string): void {
    this.source = source;
    this.panel.showSource(source);
  }

  private async publish(post: ReadyPost): Promise<void> {
    await this.during('publishing', async () => {
      const outcome = await this.tools.publisher.execute(post);
      if (outcome.kind === 'published' || outcome.kind === 'scheduled') {
        this.use('');
        this.panel.clear();
      }
      // The window that got stuck is still open, over everything outside it.
      if (outcome.kind === 'stuck') this.panel.stayReachable();
      return told(outcome);
    });
  }

  private told<T>(written: Written<T>, use: (value: T) => string): string {
    return 'value' in written ? use(written.value) : reasonOf(written);
  }

  /** Keeps the buttons off while something runs; what it answers is shown at the end. */
  private async during(key: string, run: () => Promise<string>): Promise<void> {
    this.panel.busy(true);
    this.panel.say(text(key));
    try {
      this.panel.say(await run());
    } catch (error) {
      this.panel.say(this.tools.explain(error));
    }
    this.panel.busy(false);
  }
}

function told(outcome: PublishOutcome): string {
  return text(outcome.kind === 'stuck' ? `stuck_${outcome.at}` : `post_${outcome.kind}`);
}

function reasonOf({ problem, detail }: WriterFailure): string {
  return text(`writer_${problem}`, detail);
}
