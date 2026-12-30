/** What was published on the fake feed. */
export interface FakePublished {
  readonly text: string;
  /** The name of the picture's file. */
  readonly image?: string;
  /** As the window showed it. */
  readonly scheduledFor?: string;
}

/** What the site may do differently from the usual, to try the ways a post gets stuck. */
export interface FeedQuirks {
  readonly opens?: boolean;
  readonly keepsText?: boolean;
  readonly takesSchedule?: boolean;
  readonly confirms?: boolean;
}

/**
 * LinkedIn's feed and its "Criar publicação" window, as seen on 2026-12-29: enough of them to run the extension
 * without the site. What was published is kept in `published`.
 * @example new FakeLinkedInFeed(['Um post do feed'])
 */
export class FakeLinkedInFeed {
  readonly published: FakePublished[] = [];
  /** How many clicks the posts themselves got. */
  postClicks = 0;
  private text = '';
  private image: string | undefined;
  private scheduledFor: string | undefined;

  constructor(
    posts: readonly string[] = [],
    private readonly quirks: FeedQuirks = {},
  ) {
    document.body.innerHTML = `<main><div role="button"><div>
      <span id="draft-text-replaceable-component">Comece uma publicação</span></div></div>
      ${posts.map((_, index) => postCard(index)).join('')}</main>`;
    // Texts are never put in as HTML, not even here: the site shows them as they were typed.
    document.querySelectorAll('[data-testid=expandable-text-box]').forEach((box, index) => {
      box.textContent = posts[index];
    });
    document.querySelector('[role=button]')?.addEventListener('click', () => this.start());
    document.querySelectorAll('[role=listitem]').forEach((post) =>
      post.addEventListener('click', () => {
        this.postClicks += 1;
      }),
    );
    if (typeof document.execCommand !== 'function') document.execCommand = typeInJsdom;
  }

  private start(): void {
    if (this.quirks.opens === false) return;
    // The site opens it a moment later, never at once.
    setTimeout(() => this.showComposer(openDialog()), 20);
  }

  private showComposer(dialog: HTMLElement): void {
    dialog.innerHTML = `<button data-dialog-dismiss="">x</button>
      <div data-sdui-screen="com.linkedin.sdui.flagshipnav.sharing.ShareCompose">
        <div contenteditable="true" role="textbox" tabindex="0" style="white-space: pre-wrap"
          componentkey="ShareBox_textEditor"></div>
        <div id="ShareBoxpreviewCard">${this.image === undefined ? '' : '<img alt="">'}</div>
        <div componentkey="scheduleDateTimeShareboxLabelReplaceableComponentRefShareBox">
          <p id="site-moment"></p></div>
        <button id="media"><svg id="image-outline-medium"></svg></button>
        <a id="clock"><svg id="clock-outline-medium"></svg></a>
        <button id="site-send">${this.scheduledFor === undefined ? 'Publicar' : 'Agendar'}</button></div>`;
    find(dialog, '#site-moment').textContent = this.scheduledFor ?? '';
    const editor = find(dialog, '[role=textbox]');
    editor.textContent = this.text;
    const send = find(dialog, '#site-send') as HTMLButtonElement;
    send.disabled = this.text === '';
    editor.addEventListener('input', () => {
      if (this.quirks.keepsText === false) editor.textContent = '';
      // A browser counts the empty line between two blocks twice.
      this.text = (editor.innerText ?? editor.textContent ?? '').replace(/\n{3,}/g, '\n\n');
      send.disabled = this.text === '';
    });
    find(dialog, '#media').addEventListener('click', () => this.openPicker());
    find(dialog, '#clock').addEventListener('click', () => this.showSchedule(dialog));
    send.addEventListener('click', () => setTimeout(() => this.publish(dialog), 20));
  }

  /** Creates the file field at the click and opens it from the page's own code, as LinkedIn does. */
  private openPicker(): void {
    const field = document.createElement('input');
    field.type = 'file';
    document.body.append(field);
    field.addEventListener('change', () => {
      this.showPicture(field.files?.[0]?.name ?? '');
      field.remove();
    });
    field.click();
  }

  private showPicture(name: string): void {
    const dialog = openDialog();
    dialog.innerHTML =
      '<h2>Editor</h2><img alt=""><button>Voltar</button><button id="next">Avançar</button>';
    find(dialog, '#next').addEventListener('click', () => {
      this.image = name;
      dialog.remove();
      find(document, '#ShareBoxpreviewCard').innerHTML = '<img alt="">';
    });
  }

  private showSchedule(dialog: HTMLElement): void {
    dialog.innerHTML = `<div data-sdui-screen="com.linkedin.sdui.flagshipnav.sharing.ShareSchedulePostPicker">
      <input data-testid="date-picker-input" placeholder="dd/mm/aaaa" value="29/12/2026">
      <input data-testid="time-picker-input" data-time-picker-value="1185" value="19:45">
      <button id="confirm">Confirmar</button></div>`;
    const [date, time] = dialog.querySelectorAll('input');
    date.addEventListener('change', () => (date.value = date.value.replace(/\b0/g, '')));
    time.addEventListener('change', () => {
      const [hours, minutes] = time.value.split(':').map(Number);
      const taken = this.quirks.takesSchedule === false ? 0 : hours * 60 + minutes;
      time.dataset['timePickerValue'] = String(taken);
    });
    find(dialog, '#confirm').addEventListener('click', () => {
      this.scheduledFor = `${date.value} ${time.value}`;
      this.showComposer(dialog);
    });
  }

  private publish(dialog: HTMLElement): void {
    if (this.quirks.confirms === false) return;
    const { text, image, scheduledFor } = this;
    this.published.push({ text, image, scheduledFor });
    [this.text, this.image, this.scheduledFor] = ['', undefined, undefined];
    dialog.remove();
  }
}

function postCard(index: number): string {
  return `<div role="listitem" componentkey="update-card-focus-${index}">
    <p data-testid="expandable-text-box"></p></div>`;
}

function openDialog(): HTMLElement {
  const dialog = document.createElement('dialog');
  document.body.append(dialog);
  // LinkedIn's window is a modal, which blocks clicks outside it; jsdom has no modals.
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
  return dialog;
}

function find(root: ParentNode, selector: string): HTMLElement {
  return root.querySelector(selector) as HTMLElement;
}

/** The two commands the extension uses, which jsdom does not have. */
function typeInJsdom(command: string, _showsUi?: boolean, value?: string): boolean {
  const editor = document.activeElement;
  if (command !== 'insertText' || editor === null) return true;
  editor.textContent = value ?? '';
  return editor.dispatchEvent(new Event('input', { bubbles: true }));
}
