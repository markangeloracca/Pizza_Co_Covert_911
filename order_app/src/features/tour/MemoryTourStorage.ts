/** TourStorage that forgets on reload. Used where no keystore exists (web). */

import type { TourStorage } from './TourStorage';
import type { TourId } from './tourSteps';

export class MemoryTourStorage implements TourStorage {
  private user: string | null = null;
  private seen: readonly TourId[] = [];

  async loadSeen(userKey: string): Promise<readonly TourId[]> {
    return this.user === userKey ? this.seen : [];
  }

  async saveSeen(userKey: string, seen: readonly TourId[]): Promise<void> {
    this.user = userKey;
    this.seen = seen;
  }
}
