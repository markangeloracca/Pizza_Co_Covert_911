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

import { isExpired } from './sessionLifetime';
import { sessionStorage } from './storage';
import type { SessionStage } from './types';

export type { SessionStage } from './types';

interface SessionState {
  stage: SessionStage;
  user: AuthSession | null;
  /** True until the stored session has been looked for. */
  restoring: boolean;
  signedInAt: number;
  restore: () => Promise<void>;
  signIn: (user: AuthSession) => void;
  markVerified: () => void;
  signOut: () => void;
}

export const useSessionStore = create<SessionState>((set, get) => {
  const persist = (user: AuthSession, stage: SessionStage, signedInAt: number) =>
    void sessionStorage.save({
      userId: user.userId,
      name: user.name,
      email: user.email,
      refreshToken: user.refreshToken,
      refreshExpiresAt: user.refreshExpiresAt,
      stage,
      signedInAt,
      refreshedAt: Date.now(),
    });

  /** Registered with httpClient, which calls it when a request returns 401. */
  const renew = async (): Promise<string | null> => {
    const { user, stage, signedInAt } = get();
    if (!user) return null;
    try {
      const fresh = await authService.refresh(user.refreshToken);
      setAccessToken(fresh.accessToken);
      persist(fresh, stage, signedInAt);
      set({ user: fresh });
      return fresh.accessToken;
    } catch {
      get().signOut();
      return null;
    }
  };

  const adopt = (user: AuthSession, stage: SessionStage, signedInAt: number) => {
    setAccessToken(user.accessToken);
    setRefreshHandler(renew);
    persist(user, stage, signedInAt);
    set({ user, stage, signedInAt, restoring: false });
  };

  return {
    stage: 'guest',
    user: null,
    restoring: true,
    signedInAt: 0,

    restore: async () => {
      const stored = await sessionStorage.load();
      if (!stored) {
        set({ restoring: false });
        return;
      }
      if (isExpired(stored)) {
        void sessionStorage.clear();
        set({ restoring: false });
        return;
      }
      try {
        const user = await authService.refresh(stored.refreshToken);
        adopt(user, stored.stage, stored.signedInAt);
      } catch (err) {
        // Keep the stored session when the server merely could not be reached;
        // a flaky launch should not cost a customer their place. Only an actual
        // rejection of the token means the session is over.
        const rejected = err instanceof ApiError && err.status >= 400;
        if (rejected) void sessionStorage.clear();
        set({ restoring: false });
      }
    },

    signIn: (user) => adopt(user, 'authenticated', Date.now()),

    markVerified: () => {
      const { user, signedInAt } = get();
      if (user) persist(user, 'verified', signedInAt);
      set({ stage: 'verified' });
    },

    signOut: () => {
      const { user } = get();
      if (user) void authService.signOut(user.refreshToken);
      void sessionStorage.clear();
      setAccessToken(null);
      setRefreshHandler(null);
      set({ user: null, stage: 'guest', signedInAt: 0, restoring: false });
    },
  };
});

/** True once a customer is signed in (the gateway will accept order writes). */
export const useIsSignedIn = (): boolean =>
  useSessionStore((s) => s.user !== null);
