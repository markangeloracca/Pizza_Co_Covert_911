/**
 * Order history — GET /orders for the signed-in customer (scoped by the
 * gateway from the Bearer token). Neutral pizza-order wording throughout.
 */

import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { orderService } from '@/api';
import { Icon } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { OrderHistoryRow } from '@/features/orders/OrderHistoryRow';
import { useTheme } from '@/hooks/use-theme';
import type { OrderSummary } from '@/types/order';

type LoadState = 'loading' | 'ready' | 'error';

export default function OrdersScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [state, setState] = useState<LoadState>('loading');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setState('loading');
    try {
      const list = await orderService.listOrders();
      setOrders(list);
      setState('ready');
    } catch {
      // Ordinary ordering error — no backend/internal detail (covertness rule).
      setState('error');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openOrder = useCallback(
    (orderId: string) => router.push({ pathname: '/order/[id]', params: { id: orderId } }),
    [router]
  );

  if (state === 'loading') {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  }

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <FlashList
        data={orders}
        keyExtractor={(o) => o.orderId}
        renderItem={({ item }) => <OrderHistoryRow order={item} onOpen={openOrder} />}
        refreshing={refreshing}
        onRefresh={() => load(true)}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingTop: Spacing.four,
          paddingHorizontal: Spacing.four,
          paddingBottom: insets.bottom + Spacing.six,
        }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: theme.accentSoft }]}>
              <Icon
                name={state === 'error' ? 'exclamationmark.triangle.fill' : 'bag'}
                size={28}
                color="accent"
              />
            </View>
            <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
              {state === 'error'
                ? "We couldn't load your orders. Pull to try again."
                : 'No orders yet. Your past orders will show up here.'}
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', gap: Spacing.three, paddingTop: Spacing.six },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 260,
  },
});
