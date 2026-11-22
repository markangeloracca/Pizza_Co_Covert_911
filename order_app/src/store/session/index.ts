/**
 * Session / onboarding state.
 *
 * Drives the gate in app/index.tsx:
 *   guest → needs sign-in
 *   authenticated but unverified → Stripe Identity (future add-on)
 *   verified → may order
 *
 * The session is persisted, so a customer who leaves the app comes back signed
 * in. Only the refresh token is kept; the access token is re-minted on launch.
 */

import { create } from 'zustand';

import { authService } from '@/api';
import { ApiError } from '@/api/http/httpClient';
import { setAccessToken, setRefreshHandler } from '@/api/http/authContext';
import type { AuthSession } from '@/api/types';

import { isCapped, isExpired } from './sessionLifetime';
import { sessionStorage } from './storage';
import type { SessionEndReason, SessionStage } from './types';

export type { SessionEndReason, SessionStage } from './types';

interface SessionState {
  stage: SessionStage;
  user: AuthSession | null;
  /** True until the stored session has been looked for. */
  restoring: boolean;
  signedInAt: number;
  /** Set only when the session ended on its own. Drives the notice on sign-in. */
  endedReason: SessionEndReason;
  restore: () => Promise<void>;
  signIn: (user: AuthSession) => void;
  markVerified: () => void;
  signOut: (reason?: SessionEndReason) => void;
}

/**
 * True only when the server refused the token. A transport failure arrives as
 * status 0 and means nothing about the session: the server was never asked.
 */
const isRejection = (err: unknown): boolean =>
  err instanceof ApiError && err.status >= 400;

export const useSessionStore = create<SessionState>((set, get) => {
  const persist = (user: AuthSession, stage: SessionStage, signedInAt: number) =>
    void sessionStorage.save({
      userId: user.userId,
      name: user.name,
      email: user.email,
      refreshToken: user.refreshToken,
      stage,
      signedInAt,
      refreshedAt: Date.now(),
    });

  /** Registered with httpClient, which calls it when a request returns 401. */
  const renew = async (): Promise<string | null> => {
    const { user, stage, signedInAt } = get();
    if (!user) return null;
    // The absolute cap is a ceiling on the session, not on a single token, so
    // it has to hold here too: renewals alone must never carry one past it.
    if (isCapped(signedInAt)) {
      get().signOut('expired');
      return null;
    }
    try {
      const fresh = await authService.refresh(user.refreshToken);
      setAccessToken(fresh.accessToken);
      persist(fresh, stage, signedInAt);
      set({ user: fresh });
      return fresh.accessToken;
    } catch (err) {
      // Only a refusal ends the session, and because the customer never asked
      // for that, it is flagged rather than silent. A network failure leaves
      // them signed in: this request fails, the next attempt can succeed.
      if (isRejection(err)) get().signOut('expired');
      return null;
    }
  };

  const adopt = (user: AuthSession, stage: SessionStage, signedInAt: number) => {
    setAccessToken(user.accessToken);
    setRefreshHandler(renew);
    persist(user, stage, signedInAt);
    set({ user, stage, signedInAt, restoring: false, endedReason: null });
  };

  return {
    stage: 'guest',
    user: null,
    restoring: true,
    signedInAt: 0,
    endedReason: null,

    restore: async () => {
      const stored = await sessionStorage.load();
      if (!stored) {
        set({ restoring: false });
        return;
      }
      if (isExpired(stored)) {
        void sessionStorage.clear();
        set({ restoring: false, endedReason: 'expired' });
        return;
      }
      try {
        const user = await authService.refresh(stored.refreshToken);
        adopt(user, stored.stage, stored.signedInAt);
      } catch (err) {
        // Keep the stored session when the server merely could not be reached;
        // a flaky launch should not cost a customer their place.
        const rejected = isRejection(err);
        if (rejected) void sessionStorage.clear();
        set({ restoring: false, endedReason: rejected ? 'expired' : null });
      }
    },

    signIn: (user) => adopt(user, 'authenticated', Date.now()),

    markVerified: () => {
      const { user, signedInAt } = get();
      if (user) persist(user, 'verified', signedInAt);
      set({ stage: 'verified' });
    },

    signOut: (reason = null) => {
      const { user } = get();
      if (user) void authService.signOut(user.refreshToken);
      void sessionStorage.clear();
      setAccessToken(null);
      setRefreshHandler(null);
      set({
        user: null,
        stage: 'guest',
        signedInAt: 0,
        restoring: false,
        endedReason: reason,
      });
    },
  };
});

/** True once a customer is signed in (the gateway will accept order writes). */
export const useIsSignedIn = (): boolean =>
  useSessionStore((s) => s.user !== null);
