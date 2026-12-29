import { vi } from 'vitest';

type StorageListener = (changes: Record<string, unknown>) => void;

/** The parts of Chrome's extension API the extension uses, kept in memory. */
export class FakeChrome {
  readonly kept: Record<string, unknown> = {};
  readonly messages: unknown[] = [];
  reply: unknown = 0;
  private readonly listeners: StorageListener[] = [];

  readonly storage = {
    local: {
      get: async (defaults: Record<string, unknown>) => {
        const known = Object.keys(defaults).filter((key) => key in this.kept);
        return { ...defaults, ...Object.fromEntries(known.map((key) => [key, this.kept[key]])) };
      },
      set: async (values: Record<string, unknown>) => {
        Object.assign(this.kept, structuredClone(values));
        this.listeners.forEach((listener) => listener(values));
      },
    },
    onChanged: { addListener: (listener: StorageListener) => this.listeners.push(listener) },
  };

  readonly i18n = {
    getMessage: (key: string, values: readonly string[] = []) => [key, ...values].join(' '),
  };

  readonly runtime: { id?: string; sendMessage(message: unknown): Promise<unknown> } = {
    id: 'orbit',
    sendMessage: async (message) => {
      this.messages.push(message);
      return this.reply;
    },
  };

  /** Puts a new one in place of the browser's. */
  static install(): FakeChrome {
    const fake = new FakeChrome();
    vi.stubGlobal('chrome', fake);
    return fake;
  }
}
