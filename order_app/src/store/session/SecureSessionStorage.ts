/** SessionStorage backed by the iOS Keychain / Android Keystore. */

import * as SecureStore from 'expo-secure-store';

import type { SessionStorage } from './SessionStorage';
import type { PersistedSession } from './types';

const KEY = 'session';

export class SecureSessionStorage implements SessionStorage {
  async load(): Promise<PersistedSession | null> {
    try {
      const raw = await SecureStore.getItemAsync(KEY);
      return raw ? (JSON.parse(raw) as PersistedSession) : null;
    } catch {
      // Unreadable or corrupt — treat as signed out rather than crash on launch.
      return null;
    }
  }

  async save(session: PersistedSession): Promise<void> {
    try {
      await SecureStore.setItemAsync(KEY, JSON.stringify(session), {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
    } catch {
      // Nothing to tell the customer: they stay signed in for this run.
    }
  }

  async clear(): Promise<void> {
    try {
      await SecureStore.deleteItemAsync(KEY);
    } catch {
      // Already gone.
    }
  }
}
