/** Session persistence port. The store depends on this, never on a device API. */

import type { PersistedSession } from './types';

export interface SessionStorage {
  /** Null when nothing is stored or the record cannot be read — never throws. */
  load(): Promise<PersistedSession | null>;
  save(session: PersistedSession): Promise<void>;
  clear(): Promise<void>;
}
