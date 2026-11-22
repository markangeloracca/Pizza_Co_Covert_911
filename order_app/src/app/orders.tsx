/**
 * Order history — GET /orders for the signed-in customer (scoped by the
 * gateway from the Bearer token). Neutral pizza-order wording throughout.
 *
 * Refreshed on focus and polled while focused, so a status changed elsewhere
 * reaches the list without the customer having to leave the screen.
 */

import { FlashList } from '@shopify/flash-list';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { orderService } from '@/api';
import { Icon } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { OrderHistoryRow } from '@/features/orders/OrderHistoryRow';
import { useTheme } from '@/hooks/use-theme';
import type { OrderSummary } from '@/types/order';

type LoadState = 'loading' | 'ready' | 'error';

/**
 * `initial` shows the full-screen spinner, `refresh` the pull indicator, and
 * `quiet` neither — a background refresh must not disturb a list being read.
 */
type LoadMode = 'initial' | 'refresh' | 'quiet';

const POLL_INTERVAL_MS = 20_000;

export default function OrdersScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [state, setState] = useState<LoadState>('loading');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (mode: LoadMode = 'initial') => {
    if (mode === 'refresh') setRefreshing(true);
    if (mode === 'initial') setState('loading');
    try {
      const list = await orderService.listOrders();
      setOrders(list);
      setState('ready');
    } catch {
      // Ordinary ordering error — no backend/internal detail (covertness rule).
      // A failed background poll leaves the list as it was: nothing to notice.
      if (mode !== 'quiet') setState('error');
    } finally {
      if (mode === 'refresh') setRefreshing(false);
    }
  }, []);

  const firstLoad = useRef(true);

  // This screen stays mounted under the order detail, so a status changed from
  // the command centre would never reach it on mount alone. Refetch whenever it
  // comes forward, and poll while it is the screen being looked at.
  useFocusEffect(
    useCallback(() => {
      load(firstLoad.current ? 'initial' : 'quiet');
      firstLoad.current = false;
      const timer = setInterval(() => load('quiet'), POLL_INTERVAL_MS);
      return () => clearInterval(timer);
    }, [load])
  );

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
        onRefresh={() => load('refresh')}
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
