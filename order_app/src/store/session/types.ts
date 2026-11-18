/** Session domain types. No React, no storage, no transport. */

export type SessionStage = 'guest' | 'authenticated' | 'verified';

/**
 * What survives an app restart. The access token is deliberately absent — it
 * lives 15 minutes and is always re-minted from the refresh token on launch,
 * so there is less to keep and less to leak.
 */
export interface PersistedSession {
  readonly userId: string;
  readonly name: string;
  readonly email: string;
  readonly refreshToken: string;
  /** Epoch ms, or null when the token carries no expiry (offline token). */
  readonly refreshExpiresAt: number | null;
  readonly stage: SessionStage;
  /** Epoch ms of the original sign-in. Anchors the absolute cap. */
  readonly signedInAt: number;
  /** Epoch ms of the last successful token exchange. Anchors the idle window. */
  readonly refreshedAt: number;
}
