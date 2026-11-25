/** Restores the session on launch and renews it when the app comes forward. */

import { useEffect } from 'react';
import { AppState } from 'react-native';

import { getRefreshHandler } from '@/api/http/authContext';

import { useSessionStore } from '.';
import { isDueForRenewal } from './sessionLifetime';

export function useSessionKeepAlive(): void {
  useEffect(() => {
    void useSessionStore.getState().restore();
  }, []);

  useEffect(() => {
    // Returning after a while usually means the access token has lapsed.
    // Renewing here also slides the idle window, so an app opened now and then
    // never reaches the 7-day cut-off. An app left open needs no timer: a
    // lapsed token surfaces as a 401, which httpClient refreshes and retries.
    const subscription = AppState.addEventListener('change', (status) => {
      if (status !== 'active') return;
      const { user } = useSessionStore.getState();
      if (!user || !isDueForRenewal(user.expiresAt)) return;
      void getRefreshHandler()?.();
    });
    return () => subscription.remove();
  }, []);
}
