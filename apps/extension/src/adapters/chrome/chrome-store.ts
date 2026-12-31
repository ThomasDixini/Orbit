import { PendingApplications, SentApplication } from '../../application/record-applications';
import { EMPTY_PROFILE, Preset, Profile } from '../../domain/profile';
import { PostAuthor, UNKNOWN_AUTHOR } from '../../domain/post';
import { LogEntry } from '../../domain/run-log';
import { OrbitAccess } from '../orbit/orbit-api';

/** What the user sets up once. */
export interface Settings {
  readonly profile: Profile;
  readonly presets: readonly Preset[];
  readonly dailyLimit: number;
  /** Stops before each send and waits for the user's click. */
  readonly reviewBeforeSend: boolean;
  /** Also applies to the jobs LinkedIn sends to the site of the company. */
  readonly companySites: boolean;
}

interface Stored {
  settings: Settings;
  orbit: OrbitAccess;
  author: PostAuthor;
  log: readonly LogEntry[];
  newQuestions: readonly string[];
  /** The jobs already applied to, or that the user settled by hand; no run opens them again. */
  settled: readonly string[];
  /** The jobs outside LinkedIn that are now the user's to apply to. */
  byHand: readonly LogEntry[];
  pending: readonly SentApplication[];
}

const DEFAULTS: Stored = {
  settings: {
    profile: EMPTY_PROFILE,
    presets: [],
    dailyLimit: 30,
    reviewBeforeSend: false,
    companySites: true,
  },
  orbit: { address: 'http://localhost:5050', token: '' },
  author: UNKNOWN_AUTHOR,
  log: [],
  newQuestions: [],
  settled: [],
  byHand: [],
  pending: [],
};

/** The extension's storage, which stays in this browser. */
export class ChromeStore implements PendingApplications {
  /** @example (await store.read('settings')).dailyLimit // 30 */
  async read<Key extends keyof Stored>(key: Key): Promise<Stored[Key]> {
    const found = await chrome.storage.local.get({ [key]: DEFAULTS[key] });
    return found[key] as Stored[Key];
  }

  /**
   * The settings, with the default of whatever did not exist yet when the user saved them.
   * @example (await store.settings()).companySites // true
   */
  async settings(): Promise<Settings> {
    const saved = await this.read('settings');
    return {
      ...DEFAULTS.settings,
      ...saved,
      profile: { ...EMPTY_PROFILE, ...saved.profile },
    };
  }

  /** @example await store.write('newQuestions', []) */
  async write<Key extends keyof Stored>(key: Key, value: Stored[Key]): Promise<void> {
    await chrome.storage.local.set({ [key]: value });
  }

  all(): Promise<readonly SentApplication[]> {
    return this.read('pending');
  }

  replace(pending: readonly SentApplication[]): Promise<void> {
    return this.write('pending', pending);
  }
}
