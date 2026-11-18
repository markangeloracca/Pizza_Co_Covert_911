/** SessionStorage that forgets on reload. Used where no keystore exists (web). */

import type { SessionStorage } from './SessionStorage';
import type { PersistedSession } from './types';

export class MemorySessionStorage implements SessionStorage {
  private stored: PersistedSession | null = null;

  async load(): Promise<PersistedSession | null> {
    return this.stored;
  }

  async save(session: PersistedSession): Promise<void> {
    this.stored = session;
  }

  async clear(): Promise<void> {
    this.stored = null;
  }
}
