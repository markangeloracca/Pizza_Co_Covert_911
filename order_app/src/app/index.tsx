import { Redirect } from 'expo-router';

import { useSessionStore } from '@/store/session';

/**
 * Session gate. Routes the user to the right step of onboarding, or into the
 * app once verified. Pure redirect — renders no UI of its own.
 */
export default function Index() {
  const stage = useSessionStore((s) => s.stage);

  if (stage === 'guest') return <Redirect href="/welcome" />;
  if (stage === 'authenticated') return <Redirect href="/verify-identity" />;
  return <Redirect href="/menu" />;
}
