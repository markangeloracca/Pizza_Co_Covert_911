/** How long a stored session stays usable. Pure; mirrors the realm settings. */

import type { PersistedSession } from './types';

const DAY_MS = 86_400_000;

/** Sliding window: this long without a token exchange ends the session. */
export const IDLE_WINDOW_MS = 7 * DAY_MS;

/** Hard ceiling regardless of activity (OWASP ASVS 5.0 V10.4.8). */
export const ABSOLUTE_CAP_MS = 30 * DAY_MS;

/** Renew this long before the access token lapses, to absorb clock drift. */
const RENEW_SKEW_MS = 60_000;

/** Fail closed: anything we cannot vouch for counts as expired. */
export function isExpired(stored: PersistedSession, now = Date.now()): boolean {
  if (!stored.refreshToken) return true;
  if (now - stored.refreshedAt >= IDLE_WINDOW_MS) return true;
  if (now - stored.signedInAt >= ABSOLUTE_CAP_MS) return true;
  return stored.refreshExpiresAt !== null && now >= stored.refreshExpiresAt;
}

/** True once the access token is close enough to expiry to be worth renewing. */
export function isDueForRenewal(expiresAt: number, now = Date.now()): boolean {
  return now >= expiresAt - RENEW_SKEW_MS;
}
