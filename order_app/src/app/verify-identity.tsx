import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { identityService } from '@/api';
import type { IdentityStatus } from '@/api/types';
import { Button, Card, Icon, type IconName } from '@/components/ui';
import { MaxContentWidth, Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSessionStore } from '@/store/session';

const STEPS: { icon: IconName; title: string; copy: string }[] = [
  { icon: 'person.text.rectangle.fill', title: 'Government ID', copy: 'Scan the front and back of your ID.' },
  { icon: 'faceid', title: 'Selfie check', copy: 'A quick photo to match your ID.' },
  { icon: 'lock.shield.fill', title: 'Encrypted', copy: 'Your details are secured end to end.' },
];

function statusLabel(status: IdentityStatus): string {
  switch (status) {
    case 'requires_input':
      return 'Opening secure verification…';
    case 'processing':
      return 'Verifying your identity…';
    case 'verified':
      return 'Identity verified';
    default:
      return '';
  }
}

export default function VerifyIdentity() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const markVerified = useSessionStore((s) => s.markVerified);

  const [status, setStatus] = useState<IdentityStatus>('unstarted');
  const busy = status === 'requires_input' || status === 'processing';

  const handleVerify = async () => {
    const session = await identityService.createSession();
    setStatus(session.status);
    const result = await identityService.runVerification(session.sessionId);
    setStatus('processing');
    const finalStatus = await identityService.getStatus(session.sessionId);
    setStatus(finalStatus === 'verified' ? 'verified' : result);

    if (finalStatus === 'verified') {
      markVerified();
      setTimeout(() => router.replace('/menu'), 650);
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
          We confirm every account with Stripe Identity to keep Aura Pizza safe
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
        {busy || status === 'verified' ? (
          <View style={styles.statusRow}>
            {status === 'verified' ? (
              <Icon name="checkmark.circle.fill" size={22} color="success" />
            ) : (
              <ActivityIndicator color={theme.accent} />
            )}
            <Text style={[styles.statusText, { color: theme.text }]}>
              {statusLabel(status)}
            </Text>
          </View>
        ) : (
          <Button fullWidth onPress={handleVerify} testID="verify-start">
            <Button.Text>Verify with Stripe</Button.Text>
          </Button>
        )}
        <Text style={[styles.powered, { color: theme.muted }]}>
          Powered by Stripe Identity · Demo flow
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
  powered: { fontSize: 12, textAlign: 'center' },
});
