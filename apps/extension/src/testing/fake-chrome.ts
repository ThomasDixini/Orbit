import { vi } from 'vitest';

type StorageListener = (changes: Record<string, unknown>) => void;

/** The parts of Chrome's extension API the extension uses, kept in memory. */
export class FakeChrome {
  readonly kept: Record<string, unknown> = {};
  readonly messages: unknown[] = [];
  reply: unknown = 0;
  /** Replies to the messages of a kind, before `reply`. */
  readonly replies: Record<string, unknown> = {};
  private readonly listeners: StorageListener[] = [];

  /** The tabs opened and closed, in order, such as `open https://acme.com`. */
  readonly tabCalls: string[] = [];
  /** The tabs the user closed, which the browser refuses to show or to close. */
  closedTabs: readonly number[] = [];

  private readonly area = {
    get: async (defaults: Record<string, unknown>) => {
      const known = Object.keys(defaults).filter((key) => key in this.kept);
      return { ...defaults, ...Object.fromEntries(known.map((key) => [key, this.kept[key]])) };
    },
    set: async (values: Record<string, unknown>) => {
      Object.assign(this.kept, structuredClone(values));
      this.listeners.forEach((listener) => listener(values));
    },
  };

  readonly storage = {
    local: this.area,
    session: this.area,
    onChanged: { addListener: (listener: StorageListener) => this.listeners.push(listener) },
  };

  readonly tabs = {
    create: async ({ url }: { url: string }) => {
      this.tabCalls.push(`open ${url}`);
      return { id: 7 };
    },
    update: async (tab: number) => this.touch(tab, `show ${tab}`),
    remove: async (tab: number) => this.touch(tab, `close ${tab}`),
  };

  readonly i18n = {
    getMessage: (key: string, values: readonly string[] = []) => [key, ...values].join(' '),
  };

  readonly runtime: { id?: string; sendMessage(message: unknown): Promise<unknown> } = {
    id: 'orbit',
    sendMessage: async (message) => {
      this.messages.push(message);
      const { kind } = message as { kind: string };
      return kind in this.replies ? this.replies[kind] : this.reply;
    },
  };

  private touch(tab: number, call: string): void {
    if (this.closedTabs.includes(tab)) throw new Error(`No tab with id: ${tab}.`);
    this.tabCalls.push(call);
  }

  /** Puts a new one in place of the browser's. */
  static install(): FakeChrome {
    const fake = new FakeChrome();
    vi.stubGlobal('chrome', fake);
    return fake;
  }
}
