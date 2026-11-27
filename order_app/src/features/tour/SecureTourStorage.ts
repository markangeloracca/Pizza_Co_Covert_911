/** TourStorage backed by the iOS Keychain / Android Keystore. */

import * as SecureStore from 'expo-secure-store';

import type { TourStorage } from './TourStorage';
import type { TourId } from './tourSteps';

const KEY = 'tours-seen';

/**
 * One record, for whoever signed in last — not a map of every account the
 * handset has ever seen. Keeping one record means nothing accumulates here
 * and no account's id outlives its session. The cost is that switching back
 * to an earlier account replays the tips once, which is a dismiss away.
 */
interface Record_ {
  user: string;
  seen: TourId[];
}

export class SecureTourStorage implements TourStorage {
  async loadSeen(userKey: string): Promise<readonly TourId[]> {
    try {
      const raw = await SecureStore.getItemAsync(KEY);
      if (!raw) return [];
      const record = JSON.parse(raw) as Record_;
      return record.user === userKey ? record.seen : [];
    } catch {
      // Unreadable or corrupt — show the walkthrough again rather than crash.
      return [];
    }
  }

  async saveSeen(userKey: string, seen: readonly TourId[]): Promise<void> {
    const record: Record_ = { user: userKey, seen: [...seen] };
    try {
      await SecureStore.setItemAsync(KEY, JSON.stringify(record), {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
    } catch {
      // Nothing to tell the customer: they may just see the hints once more.
    }
  }
}
