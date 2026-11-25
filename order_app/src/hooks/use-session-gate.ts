/**
 * Sends the customer back to sign-in when their session ends on its own.
 *
 * The gate in app/index.tsx only runs at launch, so without this a session
 * that lapses mid-visit leaves someone browsing and filling a cart they can
 * no longer check out. A deliberate sign-out is not handled here: that screen
 * navigates for itself.
 */

import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { useSessionStore } from '@/store/session';

export function useSessionGate(): void {
  const router = useRouter();
  const endedReason = useSessionStore((s) => s.endedReason);

  useEffect(() => {
    if (endedReason === 'expired') router.replace('/sign-in');
  }, [endedReason, router]);
}
