/** A post of the fake search. */
export interface FakePost {
  readonly author: string;
  readonly text: string;
  /** What its text links to, in the way LinkedIn writes it: through its warning page. */
  readonly links?: readonly string[];
  /** The LinkedIn job shown as a card below the text. */
  readonly card?: { readonly id: string; readonly company: string; readonly place?: string };
}

/**
 * LinkedIn's search of posts, as seen on 2026-12-30: enough of it to run the extension without the site. More
 * posts show up when the last one comes into view.
 * @example new FakeLinkedInPosts([[{ author: 'Ana', text: 'Vaga .NET', links: ['https://acme.gupy.io/jobs/7'] }]])
 */
export class FakeLinkedInPosts {
  private readonly column = document.createElement('div');

  /** `pages` holds the posts that arrive together. */
  constructor(private readonly pages: readonly (readonly FakePost[])[]) {
    const main = document.createElement('main');
    this.column.dataset['testid'] = 'lazy-column';
    main.append(this.column);
    document.body.replaceChildren(main);
    this.showPage(0);
  }

  private showPage(index: number): void {
    const posts = this.pages[index].map((post, place) => postCard(post, `${index}-${place}`));
    this.column.append(...posts);
    const last = posts.at(-1);
    if (last === undefined || index + 1 >= this.pages.length) return;
    onceInView(last, () => setTimeout(() => this.showPage(index + 1), 20));
  }
}

function onceInView(post: HTMLElement, act: () => void): void {
  if (typeof IntersectionObserver === 'function') {
    const watcher = new IntersectionObserver(([{ isIntersecting }]) => {
      if (!isIntersecting) return;
      watcher.disconnect();
      act();
    });
    return watcher.observe(post);
  }
  // jsdom draws nothing, so there the call itself is all there is to see.
  post.scrollIntoView = () => {
    post.scrollIntoView = () => undefined;
    act();
  };
}

function postCard({ author, text, links = [], card }: FakePost, key: string): HTMLElement {
  const post = document.createElement('div');
  post.setAttribute('role', 'listitem');
  post.setAttribute('componentkey', `update-card-focus${key}`);
  // Taller than the window, so the posts below it are out of view.
  post.style.minHeight = '1200px';
  post.innerHTML = `<h2><span>Publicação no feed</span></h2>
    <a href="https://www.linkedin.com/in/x/"><figure></figure></a>
    <a href="https://www.linkedin.com/in/x/"><div><p><span></span></p></div></a>
    <p><span data-testid="expandable-text-box"></span></p>`;
  // Texts are never put in as HTML, not even here.
  part(post, 'a p span').textContent = author;
  part(post, '[data-testid=expandable-text-box]').append(text, ...links.map(linkOut));
  if (card !== undefined) post.append(jobCard(card));
  return post;
}

function linkOut(address: string): HTMLElement {
  const link = document.createElement('a');
  link.href = address.startsWith('https://www.linkedin.com/')
    ? address
    : `https://www.linkedin.com/safety/go/?url=${encodeURIComponent(address)}&urlhash=x`;
  link.textContent = ' link';
  return link;
}

function jobCard({
  id,
  company,
  place = 'Brasil (Remoto)',
}: NonNullable<FakePost['card']>): HTMLElement {
  const link = document.createElement('a');
  link.href = `https://www.linkedin.com/jobs/view/${id}/?trackingId=x&isJobSearch=false`;
  link.innerHTML = `<figure aria-hidden="true"></figure><p><span>Dev ${id} (Vaga verificada)</span>
    <span aria-hidden="true">Dev ${id}<span> </span></span></p><p></p><p></p>
    <button role="link" type="button"><span>Ver vaga</span></button><p><span>Avaliando candidaturas</span></p>`;
  const [, companyLine, placeLine] = link.querySelectorAll('p');
  companyLine.textContent = company;
  placeLine.textContent = place;
  return link;
}

function part(root: ParentNode, selector: string): HTMLElement {
  return root.querySelector(selector) as HTMLElement;
}
