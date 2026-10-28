/**
 * Session / onboarding state.
 *
 * Drives the gate in app/index.tsx:
 *   guest → needs sign-in
 *   authenticated but unverified → Stripe Identity (future add-on)
 *   verified → may order
 *
 * On sign-in the access token is published to `authContext` so `httpClient`
 * can attach the bearer, and a refresh hook is registered there so an expired
 * token is renewed transparently (and a failed renewal signs the user out).
 */

import { create } from 'zustand';
import { authService } from '@/api';
import type { AuthSession } from '@/api/types';
import { setAccessToken, setRefreshHandler } from '@/api/http/authContext';

export type SessionStage = 'guest' | 'authenticated' | 'verified';

interface SessionState {
  stage: SessionStage;
  user: AuthSession | null;
  signIn: (user: AuthSession) => void;
  markVerified: () => void;
  signOut: () => void;
}

export const useSessionStore = create<SessionState>((set, get) => ({
  stage: 'guest',
  user: null,
  signIn: (user) => {
    setAccessToken(user.accessToken);
    setRefreshHandler(async () => {
      const current = get().user;
      if (!current) return null;
      try {
        const fresh = await authService.refresh(current.refreshToken);
        set({ user: fresh });
        setAccessToken(fresh.accessToken);
        return fresh.accessToken;
      } catch {
        get().signOut();
        return null;
      }
    });
    set({ user, stage: 'authenticated' });
  },
  markVerified: () => set({ stage: 'verified' }),
  signOut: () => {
    setAccessToken(null);
    setRefreshHandler(null);
    set({ user: null, stage: 'guest' });
  },
}));

/** True once a customer is signed in (the gateway will accept order writes). */
export const useIsSignedIn = (): boolean =>
  useSessionStore((s) => s.user !== null);
