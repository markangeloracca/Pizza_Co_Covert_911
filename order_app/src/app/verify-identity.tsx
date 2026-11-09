/**
 * Verify identity — the sign-up step that confirms the account belongs to a
 * real person holding valid ID.
 *
 *   POST /identity/session → session id + single-use ephemeral key
 *   native sheet            → document + selfie capture, run by the SDK
 *   GET  /identity/status   → the outcome, in the backend's own wording
 *
 * The app holds no verification configuration and never sees a verified
 * output. It passes the two values from the backend straight to the sheet and
 * keeps neither: the key is single-use, expires within the hour, and must not
 * be stored, logged, or put in a URL. The only thing ever written out is a
 * development-build warning when a call throws, which carries our own fault
 * and nothing of the customer's.
 *
 * `presentIdentityVerificationSheet` is used rather than the SDK's
 * `useStripeIdentity` hook because it returns the result of the call. The hook
 * instead exposes the last status as state, which does not change when the
 * same outcome happens twice — so a customer who completes the sheet, fails
 * the check, and tries again would get no response the second time.
 *
 * Wording stays ordinary throughout: a failed check reads as "we couldn't
 * confirm your details", never as a provider or backend error.
 *
 * The check is offered once per sign-in and is not a barrier. Whatever comes
 * of it -- passed, failed, declined -- the customer carries on into the app,
 * and the gate in app/index.tsx does not ask twice. So every path off this
 * screen marks the prompt as spent; a failure must never leave someone on a
 * screen whose only button is the one that just failed them.
 */

import { presentIdentityVerificationSheet } from '@stripe/stripe-identity-react-native';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { identityService } from '@/api';
import { Button, Card, Icon, type IconName } from '@/components/ui';
import { MaxContentWidth, Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSessionStore } from '@/store/session';

// A square mark for the sheet's header; the app icon doubles as it. Resolved
// once at module scope — it is a static asset, so there is nothing to redo per
// render.
//
// Called optionally because on web there is no native asset registry and the
// method itself is absent, not merely unhelpful. This runs at module scope, so
// calling it outright throws before the component renders, and expo-router
// imports every route to validate the tree -- which takes the whole web bundle
// down over a screen the customer may never open. Undefined is handled as an
// ordinary failure in handleVerify below.
const BRAND_LOGO = Image.resolveAssetSource?.(require('../../assets/images/icon.png'));

/** A document check normally settles at once, but may finish asynchronously. */
const SETTLE_ATTEMPTS = 5;
const SETTLE_DELAY_MS = 1500;
/** Long enough for the success line to be read before the screen changes. */
const HANDOFF_DELAY_MS = 650;

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const STEPS: { icon: IconName; title: string; copy: string }[] = [
  {
    icon: 'person.text.rectangle.fill',
    title: 'Government ID',
    copy: 'Scan the front and back of your ID.',
  },
  { icon: 'faceid', title: 'Selfie check', copy: 'A quick photo to match your ID.' },
  { icon: 'lock.shield.fill', title: 'Encrypted', copy: 'Your details are secured end to end.' },
];

/** What the screen is doing, which is not the same as the check's status. */
type Phase = 'idle' | 'opening' | 'confirming' | 'done';

export default function VerifyIdentity() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const markVerified = useSessionStore((s) => s.markVerified);
  const markIdentityPrompted = useSessionStore((s) => s.markIdentityPrompted);

  const [phase, setPhase] = useState<Phase>('idle');
  const [notice, setNotice] = useState<string | null>(null);
  const busy = phase === 'opening' || phase === 'confirming';

  /**
   * Ask the backend what the outcome was. The document check usually finishes
   * while the customer is still here; when it has not, we look a few more
   * times rather than leaving them on a spinner forever.
   */
  const settle = async () => {
    for (let attempt = 0; attempt < SETTLE_ATTEMPTS; attempt += 1) {
      const state = await identityService.getStatus();
      if (state.status === 'verified') {
        setPhase('done');
        setNotice(state.message);
        markVerified();
        await delay(HANDOFF_DELAY_MS);
        router.replace('/menu');
        return;
      }
      if (state.status !== 'processing') {
        setPhase('idle');
        setNotice(state.message);
        return;
      }
      await delay(SETTLE_DELAY_MS);
    }
    // Still being confirmed. Nothing is wrong, so say so and let them move on.
    setPhase('idle');
    setNotice("We're still confirming your details. You can check back shortly.");
  };

  /** Leave without a verified result. An ordinary choice, not a failure. */
  const handleSkip = () => {
    markIdentityPrompted();
    router.replace('/menu');
  };

  const handleVerify = async () => {
    setPhase('opening');
    setNotice(null);
    try {
      if (!BRAND_LOGO) throw new Error('No brand mark for the verification sheet');
      const session = await identityService.createSession();
      const { status } = await presentIdentityVerificationSheet({
        sessionId: session.sessionId,
        ephemeralKeySecret: session.ephemeralKeySecret,
        brandLogo: BRAND_LOGO,
      });

      if (status === 'FlowCompleted') {
        setPhase('confirming');
        await settle();
        return;
      }

      setPhase('idle');
      // Backing out is a normal thing to do, so it is not reported as a fault.
      setNotice(
        status === 'FlowCanceled'
          ? null
          : "We couldn't confirm your details. Please try again."
      );
    } catch (error) {
      // A throw here is a fault in our own setup -- an unreachable backend, or
      // a build without the native module, which is what running in Expo Go
      // looks like. It says nothing about the customer, and the notice below
      // deliberately does not distinguish it from a failed check, so without
      // this a developer sees the same sentence either way and has nothing to
      // go on. `ApiError` carries status and path only, never a response body,
      // so no session key can reach here. Stripped from production builds.
      if (__DEV__) console.warn('[verify-identity]', error);
      setPhase('idle');
      setNotice("We couldn't confirm your details right now. Please try again.");
    }
  };

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.background,
          paddingTop: insets.top + Spacing.five,
          paddingBottom: insets.bottom + Spacing.four,
        },
      ]}
    >
      <View style={styles.header}>
        <View style={[styles.badge, { backgroundColor: theme.accentSoft }]}>
          <Icon name="checkmark.shield.fill" size={34} color="accent" />
        </View>
        <Text style={[styles.title, { color: theme.text }]}>Verify your identity</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          We confirm every account with Stripe Identity to keep Pizza Co. safe
          and trusted.
        </Text>
      </View>

      <Card padded style={styles.steps}>
        {STEPS.map((step) => (
          <View key={step.title} style={styles.step}>
            <View style={[styles.stepGlyph, { backgroundColor: theme.accentSoft }]}>
              <Icon name={step.icon} size={22} color="accent" />
            </View>
            <View style={styles.stepText}>
              <Text style={[styles.stepTitle, { color: theme.text }]}>{step.title}</Text>
              <Text style={[styles.stepCopy, { color: theme.textSecondary }]}>
                {step.copy}
              </Text>
            </View>
          </View>
        ))}
      </Card>

      <View style={styles.footer}>
        {busy || phase === 'done' ? (
          <View style={styles.statusRow}>
            {phase === 'done' ? (
              <Icon name="checkmark.circle.fill" size={22} color="success" />
            ) : (
              <ActivityIndicator color={theme.accent} />
            )}
            <Text style={[styles.statusText, { color: theme.text }]}>
              {phase === 'done'
                ? (notice ?? 'Your account is all set.')
                : phase === 'confirming'
                  ? 'Confirming your details…'
                  : 'Opening secure verification…'}
            </Text>
          </View>
        ) : (
          <>
            {notice ? (
              <Text style={[styles.notice, { color: theme.textSecondary }]}>{notice}</Text>
            ) : null}
            <Button fullWidth onPress={handleVerify}>
              <Button.Text>Verify with Stripe</Button.Text>
            </Button>
            <Button fullWidth variant="ghost" onPress={handleSkip}>
              <Button.Text>Not now</Button.Text>
            </Button>
          </>
        )}
        <Text style={[styles.powered, { color: theme.muted }]}>
          Powered by Stripe Identity
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.five,
  },
  header: { alignItems: 'center', gap: Spacing.two },
  badge: {
    width: 64,
    height: 64,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 26, fontWeight: '800', textAlign: 'center' },
  subtitle: { fontSize: 15, lineHeight: 21, textAlign: 'center' },
  steps: { gap: Spacing.three },
  step: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  stepGlyph: {
    width: 44,
    height: 44,
    borderRadius: Radii.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { flex: 1, gap: 2 },
  stepTitle: { fontSize: 15, fontWeight: '700' },
  stepCopy: { fontSize: 13, lineHeight: 18 },
  footer: { marginTop: 'auto', gap: Spacing.three },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
  },
  statusText: { fontSize: 16, fontWeight: '700' },
  notice: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
  powered: { fontSize: 12, textAlign: 'center' },
});
