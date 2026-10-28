import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card, Icon } from '@/components/ui';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Ordinary order-progress steps. Never emergency wording (covertness rule). */
const STEPS = ['Order placed', 'Preparing', 'Out for delivery', 'Delivered'];
const ACTIVE_STEP = 1;

export default function Confirmation() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { orderId, eta } = useLocalSearchParams<{ orderId?: string; eta?: string }>();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.background,
          paddingTop: insets.top + Spacing.six,
          paddingBottom: insets.bottom + Spacing.four,
        },
      ]}
    >
      <View style={styles.hero}>
        <View style={[styles.check, { backgroundColor: theme.success }]}>
          <Icon name="checkmark" size={38} color="onAccent" weight="bold" />
        </View>
        <Text style={[styles.title, { color: theme.text }]}>Your order is on its way</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          Thanks for your order! We&apos;re preparing it now and a courier is on
          the way to you.
        </Text>
      </View>

      <Card padded style={styles.details}>
        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Order</Text>
          <Text style={[styles.detailValue, { color: theme.text }]}>
            #{(orderId ?? '').slice(0, 8).toUpperCase() || '—'}
          </Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Estimated arrival
          </Text>
          <Text style={[styles.detailValue, { color: theme.text }]}>{eta ?? '25–35 min'}</Text>
        </View>

        <View style={styles.steps}>
          {STEPS.map((step, i) => {
            const done = i <= ACTIVE_STEP;
            return (
              <View key={step} style={styles.step}>
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor: done ? theme.accent : theme.backgroundElement,
                      borderColor: done ? theme.accent : theme.border,
                    },
                  ]}
                />
                <Text
                  style={[
                    styles.stepLabel,
                    { color: done ? theme.text : theme.muted, fontWeight: done ? '700' : '500' },
                  ]}
                >
                  {step}
                </Text>
              </View>
            );
          })}
        </View>
      </Card>

      <View style={styles.footer}>
        <Button fullWidth onPress={() => router.replace('/menu')}>
          <Button.Text>Back to Menu</Button.Text>
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: Spacing.four, gap: Spacing.five },
  hero: { alignItems: 'center', gap: Spacing.two },
  check: {
    width: 72,
    height: 72,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.one,
  },
  title: { fontSize: 26, fontWeight: '800', textAlign: 'center' },
  subtitle: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  details: { gap: Spacing.three },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between' },
  detailLabel: { fontSize: 14, fontWeight: '500' },
  detailValue: { fontSize: 15, fontWeight: '800' },
  steps: { gap: Spacing.three, marginTop: Spacing.one },
  step: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  dot: { width: 16, height: 16, borderRadius: Radii.pill, borderWidth: 2 },
  stepLabel: { fontSize: 15 },
  footer: { marginTop: 'auto' },
});
