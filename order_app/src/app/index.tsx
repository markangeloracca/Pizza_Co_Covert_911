import { Redirect } from 'expo-router';

import { useSessionStore } from '@/store/session';

/**
 * Session gate. Routes the user to the right step of onboarding, or into the
 * app once there is nothing left to ask. Pure redirect — renders no UI.
 *
 * The identity check is a prompt, not a barrier: once it has been put to the
 * customer it is not put again, whatever came of it. Only `stage` records
 * whether anyone actually passed.
 */
export default function Index() {
  const stage = useSessionStore((s) => s.stage);
  const identityPrompted = useSessionStore((s) => s.identityPrompted);

  if (stage === 'guest') return <Redirect href="/welcome" />;
  if (stage === 'authenticated' && !identityPrompted) {
    return <Redirect href="/verify-identity" />;
  }
  return <Redirect href="/menu" />;
}
