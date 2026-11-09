/**
 * Session / onboarding state.
 *
 * Drives the gate in app/index.tsx:
 *   guest → needs sign-in
 *   authenticated, not yet asked → the identity check
 *   anything else → may order
 *
 * The identity check is offered once per sign-in and is not a barrier: a
 * customer who fails it, cancels it, or declines it goes on into the app just
 * the same. `identityPrompted` is what makes it once — without it the gate
 * would send an unverified customer straight back to the check from every
 * cold start of the tab bar. It says only "we have asked", never "they
 * passed"; `stage === 'verified'` is the only claim that anyone was verified.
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
  /** Whether the identity check has been put to this customer yet. */
  identityPrompted: boolean;
  user: AuthSession | null;
  signIn: (user: AuthSession) => void;
  markVerified: () => void;
  markIdentityPrompted: () => void;
  signOut: () => void;
}

export const useSessionStore = create<SessionState>((set, get) => ({
  stage: 'guest',
  identityPrompted: false,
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
    // A fresh sign-in is asked again, even on the same device.
    set({ user, stage: 'authenticated', identityPrompted: false });
  },
  markVerified: () => set({ stage: 'verified', identityPrompted: true }),
  markIdentityPrompted: () => set({ identityPrompted: true }),
  signOut: () => {
    setAccessToken(null);
    setRefreshHandler(null);
    set({ user: null, stage: 'guest', identityPrompted: false });
  },
}));

/** True once a customer is signed in (the gateway will accept order writes). */
export const useIsSignedIn = (): boolean =>
  useSessionStore((s) => s.user !== null);
