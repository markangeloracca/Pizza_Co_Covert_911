/** The one place the session store is chosen (DIP). */

import { Platform } from 'react-native';

import { MemorySessionStorage } from './MemorySessionStorage';
import { SecureSessionStorage } from './SecureSessionStorage';
import type { SessionStorage } from './SessionStorage';

/**
 * A refresh token good for days belongs in the keystore, never in web storage,
 * so the browser build keeps the old in-memory behaviour.
 */
export const sessionStorage: SessionStorage =
  Platform.OS === 'web' ? new MemorySessionStorage() : new SecureSessionStorage();
