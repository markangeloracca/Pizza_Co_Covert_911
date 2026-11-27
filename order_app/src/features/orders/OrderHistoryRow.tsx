import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, Icon } from '@/components/ui';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { OrderSummary } from '@/types/order';
import {
  formatWhen,
  isCancelled,
  isComplete,
  statusLabel,
} from '@/utils/orderStatus';

interface OrderHistoryRowProps {
  order: OrderSummary;
  onOpen: (orderId: string) => void;
}

/** One order in the history list. Memoized (react-native-skills list-item-memo). */
function OrderHistoryRowBase({ order, onOpen }: OrderHistoryRowProps) {
  const theme = useTheme();
  const cancelled = isCancelled(order.status);
  const complete = isComplete(order.status);
  const accent = cancelled ? theme.muted : complete ? theme.success : theme.accent;

  return (
    <Pressable
      onPress={() => onOpen(order.orderId)}
      testID={`order-row-${order.orderId}`}
      accessibilityRole="button"
      accessibilityLabel={`Order ${order.orderId.slice(0, 8)}, ${statusLabel(order.status)}`}
    >
      <Card padded style={styles.card}>
        <View style={[styles.badge, { backgroundColor: theme.accentSoft }]}>
          <Icon
            name={cancelled ? 'xmark' : complete ? 'checkmark' : 'bag.fill'}
            size={18}
            color={cancelled ? 'muted' : complete ? 'success' : 'accent'}
          />
        </View>

        <View style={styles.info}>
          <View style={styles.titleRow}>
            <Text style={[styles.status, { color: theme.text }]} numberOfLines={1}>
              {statusLabel(order.status)}
            </Text>
            <Text style={[styles.when, { color: theme.muted }]}>
              {formatWhen(order.updatedAt)}
            </Text>
          </View>
          <Text style={[styles.message, { color: theme.textSecondary }]} numberOfLines={2}>
            {order.displayMessage}
          </Text>
          <Text style={[styles.ref, { color: accent }]}>
            #{order.orderId.slice(0, 8).toUpperCase()}
          </Text>
        </View>

        <Icon name="chevron.right" size={14} color="muted" />
      </Card>
    </Pressable>
  );
}

export const OrderHistoryRow = memo(OrderHistoryRowBase);

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    marginBottom: Spacing.three,
  },
  badge: {
    width: 42,
    height: 42,
    borderRadius: Radii.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  status: { flex: 1, fontSize: 16, fontWeight: '800' },
  when: { fontSize: 12, fontWeight: '600' },
  message: { fontSize: 13, lineHeight: 18 },
  ref: { fontSize: 12, fontWeight: '700', marginTop: 2 },
});
