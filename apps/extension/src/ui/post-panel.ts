import { PageFile } from '../domain/page-file';
import { MAX_POST_LENGTH, PostDrafts, PostIdea, PostStyle, ReadyPost } from '../domain/post';
import { cardFile, paintCard } from './card-painter';
import { toPageFile } from './files';
import { FloatingBox } from './floating-box';
import { POST_LAYOUT } from './post-layout';
import { text } from './texts';

const SHOWN_SOURCE_LENGTH = 90;
const TYPING_EVENTS = ['keydown', 'keypress', 'keyup'] as const;

/** What the user can do from the post panel. */
export interface PostPanelActions {
  write(typed: string, style: PostStyle): void;
  suggest(): void;
  pickSource(): void;
  dropSource(): void;
  publish(post: ReadyPost): void;
  openOptions(): void;
}

/** The box shown over the feed: a subject goes in, versions come out, and the chosen one goes to LinkedIn. */
export class PostPanel extends FloatingBox {
  private drafts: PostDrafts = { versions: [], questions: [] };
  /** The versions as the user left them, so changing between them loses no edit. */
  private texts: string[] = [];
  private chosen = 0;

  constructor(private readonly actions: PostPanelActions) {
    super('orbit-post-panel', POST_LAYOUT);
    // LinkedIn has shortcuts on plain letters and would take what is typed here for them.
    TYPING_EVENTS.forEach((name) =>
      this.host.addEventListener(name, (event) => event.stopPropagation()),
    );
    this.listenToRequest();
    this.listenToResult();
  }

  override show(visible: boolean): void {
    super.show(visible);
    // Left in a window of LinkedIn's that closed, the box would be gone with it.
    const lost = !this.host.isConnected || this.host.closest('dialog:not([open])') !== null;
    if (lost) document.body.append(this.host);
  }

  busy(busy: boolean): void {
    ['write', 'suggest', 'pick', 'publish', 'fill'].forEach((id) => {
      this.part<HTMLButtonElement>(id).disabled = busy;
    });
  }

  /** Shows the post the user is reacting to; nothing when there is none. */
  showSource(source: string): void {
    this.part('source').hidden = source === '';
    this.part('sourceText').textContent = text('reactingTo', source.slice(0, SHOWN_SOURCE_LENGTH));
  }

  /** Lists subjects to choose from; choosing one writes it in the subject. */
  offerIdeas(ideas: readonly PostIdea[]): void {
    this.part('ideas').replaceChildren(...ideas.map((idea) => this.ideaLine(idea)));
  }

  offerDrafts(drafts: PostDrafts): void {
    this.drafts = drafts;
    this.texts = drafts.versions.map((version) => version.text);
    this.part('questions').replaceChildren(...drafts.questions.map(line));
    this.part('versions').replaceChildren(
      ...drafts.versions.map((version, index) =>
        button(version.angle || String(index + 1), () => this.choose(index)),
      ),
    );
    this.part('result').hidden = drafts.versions.length === 0;
    if (drafts.versions.length > 0) this.choose(0);
  }

  /** Back to an empty subject, after a post went out. */
  clear(): void {
    this.part<HTMLTextAreaElement>('subject').value = '';
    this.part<HTMLInputElement>('later').checked = false;
    this.part('whenLabel').hidden = true;
    this.offerIdeas([]);
    this.offerDrafts({ versions: [], questions: [] });
  }

  private listenToRequest(): void {
    this.on('open', () => this.unfold(true));
    this.on('close', () => this.unfold(false));
    this.on('options', () => this.actions.openOptions());
    this.on('suggest', () => this.actions.suggest());
    this.on('pick', () => this.actions.pickSource());
    this.on('dropSource', () => this.actions.dropSource());
    this.on('write', () => {
      const style = this.part<HTMLSelectElement>('style').value as PostStyle;
      this.actions.write(this.part<HTMLTextAreaElement>('subject').value.trim(), style);
    });
  }

  private listenToResult(): void {
    this.part('text').addEventListener('input', () => this.keepText());
    this.part('image').addEventListener('change', () => this.showImage());
    this.part('later').addEventListener('change', () => this.showLater());
    this.on('publish', () => void this.approve(true));
    this.on('fill', () => void this.approve(false));
  }

  private unfold(open: boolean): void {
    this.part('box').className = open ? 'wide' : 'small';
    this.part('open').hidden = open;
    this.part('studio').hidden = !open;
  }

  private ideaLine(idea: PostIdea): HTMLElement {
    const choose = () => {
      const words = [idea.subject, idea.link].filter(Boolean).join('\n');
      this.part<HTMLTextAreaElement>('subject').value = words;
      this.part<HTMLSelectElement>('style').value = idea.style;
      this.offerIdeas([]);
    };
    const item = document.createElement('li');
    const why = document.createElement('small');
    why.textContent = idea.why;
    item.append(button(idea.subject, choose), why);
    return item;
  }

  private choose(index: number): void {
    this.chosen = index;
    [...this.part('versions').children].forEach((tab, place) =>
      tab.setAttribute('aria-pressed', String(place === index)),
    );
    this.part<HTMLTextAreaElement>('text').value = this.texts[index];
    this.keepText();
    this.showImage();
  }

  private keepText(): void {
    const written = this.part<HTMLTextAreaElement>('text').value;
    this.texts[this.chosen] = written;
    this.part('length').textContent = `${written.length}/${MAX_POST_LENGTH}`;
    this.part('length').classList.toggle('over', written.length > MAX_POST_LENGTH);
  }

  private showImage(): void {
    const choice = this.part<HTMLSelectElement>('image').value;
    this.part('card').hidden = choice !== 'card';
    this.part('fileLabel').hidden = choice !== 'file';
    if (choice === 'card') paintCard(this.canvas(), this.drafts.versions[this.chosen].card);
  }

  private showLater(): void {
    const later = this.part<HTMLInputElement>('later').checked;
    this.part('whenLabel').hidden = !later;
    this.part('publish').textContent = text(later ? 'schedule' : 'publish');
  }

  /** Hands the post on as it is on the screen, or says what is missing. */
  private async approve(send: boolean): Promise<void> {
    const written = this.texts[this.chosen].trim();
    if (written === '' || written.length > MAX_POST_LENGTH) return this.say(text('badLength'));
    const later = this.part<HTMLInputElement>('later').checked;
    const on = new Date(this.part<HTMLInputElement>('when').value);
    // A date left empty is not a number, so it fails this too.
    if (later && !(on.getTime() > Date.now())) return this.say(text('badMoment'));
    const image = await this.image();
    if (image === 'missing') return this.say(text('noImage'));
    this.actions.publish({ text: written, image, on: later ? on : undefined, send });
  }

  private async image(): Promise<PageFile | undefined | 'missing'> {
    const choice = this.part<HTMLSelectElement>('image').value;
    if (choice === 'none') return undefined;
    if (choice === 'card') return cardFile(this.canvas());
    const file = this.part<HTMLInputElement>('file').files?.[0];
    return file === undefined ? 'missing' : toPageFile(file);
  }

  private canvas(): HTMLCanvasElement {
    return this.part<HTMLCanvasElement>('card');
  }
}

function button(name: string, act: () => void): HTMLButtonElement {
  const made = document.createElement('button');
  made.textContent = name;
  made.addEventListener('click', act);
  return made;
}

function line(words: string): HTMLElement {
  const item = document.createElement('li');
  item.textContent = words;
  return item;
}
