
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { orderService } from '@/api';
import { Button, Card, Icon } from '@/components/ui';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useActiveOrderLocationStore } from '@/store/activeOrderLocation';
import type { OrderSummary } from '@/types/order';

/** Ordinary pizza-order progress. Never expose emergency terminology. */
const STEPS = [
  'Order placed',
  'Preparing',
  'Out for delivery',
  'Delivered',
];

const POLL_INTERVAL_MS = 10_000;

/** Translate backend statuses to customer-facing stages. */
function getActiveStep(status: string): number {
  switch (status) {
    case 'ORDER_CONFIRMED':
      return 0;

    case 'PREPARING_IN_KITCHEN':
    case 'IN_THE_OVEN':
      return 1;

    case 'OUT_FOR_DELIVERY':
      return 2;

    case 'DELIVERED':
      return 3;

    default:
      return 0;
  }
}

/** Keep all messages ordinary and customer-friendly. */
function getStatusCopy(status?: string) {
  switch (status) {
    case 'ORDER_CONFIRMED':
      return {
        title: 'Order confirmed!',
        subtitle: "Thanks for your order! We're getting started.",
      };

    case 'PREPARING_IN_KITCHEN':
    case 'IN_THE_OVEN':
      return {
        title: 'Your order is being prepared',
        subtitle: "We're preparing your pizza for delivery.",
      };

    case 'OUT_FOR_DELIVERY':
      return {
        title: 'Your order is on its way!',
        subtitle: 'Your courier is on the way to you.',
      };

    case 'DELIVERED':
      return {
        title: 'Your order has arrived!',
        subtitle: 'Your delivery is complete. Enjoy your pizza!',
      };

    case 'ORDER_CANCELLED':
      return {
        title: 'Order cancelled',
        subtitle: 'Your order has been cancelled.',
      };

    default:
      return {
        title: 'Checking order status',
        subtitle: 'Getting the latest progress for your order.',
      };
  }
}

export default function Confirmation() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { orderId, eta } = useLocalSearchParams<{
    orderId?: string;
    eta?: string;
  }>();

  const normalizedOrderId = orderId?.trim();
  const syncOrderStatus = useActiveOrderLocationStore((s) => s.syncOrderStatus);

  const [summary, setSummary] = useState<OrderSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusError, setStatusError] = useState(false);

  useEffect(() => {
    let active = true;
    let pending = false;

    setSummary(null);
    setLoading(true);
    setStatusError(false);

    if (!normalizedOrderId) {
      setLoading(false);
      setStatusError(true);
      return;
    }

    const fetchStatus = async () => {
      // Prevent overlapping requests.
      if (pending || !active) return;
      pending = true;

      try {
        const result = await orderService.getOrderStatus(
          normalizedOrderId
        );

        if (active) {
          setSummary(result);
          setStatusError(false);
          syncOrderStatus(normalizedOrderId, result.status);
        }
      } catch {
        if (active) {
          // Preserve the last known status on temporary errors.
          setStatusError(true);
        }
      } finally {
        pending = false;

        if (active) {
          setLoading(false);
        }
      }
    };

    // Fetch immediately, then refresh while mounted.
    void fetchStatus();

    const interval = setInterval(() => {
      void fetchStatus();
    }, POLL_INTERVAL_MS);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [normalizedOrderId]);

  const status = summary?.status;
  const activeStep = getActiveStep(status ?? '');
  const copy = getStatusCopy(status);

  const cancelled = status === 'ORDER_CANCELLED';
  const delivered = status === 'DELIVERED';

  const estimatedArrival =
    delivered
      ? 'Delivered'
      : cancelled
        ? '—'
        : typeof summary?.driverEtaMinutes === 'number' &&
            summary.driverEtaMinutes > 0
          ? `${summary.driverEtaMinutes} min`
          : eta ?? '25–35 min';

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
        <View
          style={[
            styles.check,
            { backgroundColor: theme.success },
          ]}
        >
          <Icon
            name="checkmark"
            size={38}
            color="onAccent"
            weight="bold"
          />
        </View>

        <Text testID="confirmation-title" style={[styles.title, { color: theme.text }]}>
          {copy.title}
        </Text>

        <Text
          style={[
            styles.subtitle,
            { color: theme.textSecondary },
          ]}
        >
          {copy.subtitle}
        </Text>
      </View>

      <Card padded style={styles.details}>
        <View style={styles.detailRow}>
          <Text
            style={[
              styles.detailLabel,
              { color: theme.textSecondary },
            ]}
          >
            Order
          </Text>

          <Text
            testID="confirmation-order-number"
            style={[
              styles.detailValue,
              { color: theme.text },
            ]}
          >
            #{(normalizedOrderId ?? '').slice(0, 8).toUpperCase() || '—'}
          </Text>
        </View>

        <View style={styles.detailRow}>
          <Text
            style={[
              styles.detailLabel,
              { color: theme.textSecondary },
            ]}
          >
            Estimated arrival
          </Text>

          <Text
            style={[
              styles.detailValue,
              { color: theme.text },
            ]}
          >
            {estimatedArrival}
          </Text>
        </View>

        <View style={styles.steps}>
          {STEPS.map((step, i) => {
            const done =
              !cancelled && summary !== null && i <= activeStep;

            return (
              <View key={step} style={styles.step}>
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor: done
                        ? theme.accent
                        : theme.backgroundElement,
                      borderColor: done
                        ? theme.accent
                        : theme.border,
                    },
                  ]}
                />

                <Text
                  style={[
                    styles.stepLabel,
                    {
                      color: done ? theme.text : theme.muted,
                      fontWeight: done ? '700' : '500',
                    },
                  ]}
                >
                  {step}
                </Text>
              </View>
            );
          })}
        </View>

        {loading ? (
          <Text
            style={[
              styles.notice,
              { color: theme.textSecondary },
            ]}
          >
            Checking latest order status...
          </Text>
        ) : null}

        {statusError ? (
          <Text
            style={[
              styles.notice,
              { color: theme.textSecondary },
            ]}
          >
            Unable to refresh order status. We'll try again shortly.
          </Text>
        ) : null}
      </Card>

      <View style={styles.footer}>
        <Button
          fullWidth
          testID="confirmation-back-to-menu"
          onPress={() => router.replace('/menu')}
        >
          <Button.Text>Back to Menu</Button.Text>
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: Spacing.four,
    gap: Spacing.five,
  },
  hero: {
    alignItems: 'center',
    gap: Spacing.two,
  },
  check: {
    width: 72,
    height: 72,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.one,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  details: {
    gap: Spacing.three,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  detailLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  detailValue: {
    fontSize: 15,
    fontWeight: '800',
  },
  steps: {
    gap: Spacing.three,
    marginTop: Spacing.one,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: Radii.pill,
    borderWidth: 2,
  },
  stepLabel: {
    fontSize: 15,
  },
  notice: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: Spacing.two,
    textAlign: 'center',
  },
  footer: {
    marginTop: 'auto',
  },
});