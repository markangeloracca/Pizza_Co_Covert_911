/**
 * Order detail — live status, in-flight modification, and cancellation.
 *
 *   GET  /order-status?orderId=     → current neutral progress
 *   POST /order/{id}/modify         → append add-ons / update instructions
 *   POST /order/{id}/cancel         → PIN rides in `promoOrLoyaltyCode`
 *
 * Covertness:
 *  • All wording is ordinary pizza-order wording.
 *  • The cancel PIN is opaque to the app. A genuine Safe PIN and the universal
 *    Duress PIN are sent identically and the backend returns the same neutral
 *    response to both — the app must never inspect, branch on, or log it.
 *  • While the order is active the status is refreshed quietly in the
 *    background; a failed refresh is swallowed (no alarming error).
 */

import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { orderService } from '@/api';
import { Button, Card, Icon, SectionLabel, TextField } from '@/components/ui';
import { Radii, Spacing } from '@/constants/theme';
import { OptionPeekRow } from '@/features/menu/OptionPeekRow';
import { useTheme } from '@/hooks/use-theme';
import { useEnsureCodebook } from '@/store/codebook';
import { useActiveOrderLocationStore } from '@/store/activeOrderLocation';
import { resolveOptions, useMenuOrderAddOns, useMenuStore } from '@/store/menu';
import type { OrderSummary } from '@/types/order';
import {
  ORDER_STEPS,
  canModify,
  formatWhen,
  isCancelled,
  statusLabel,
  statusStep,
} from '@/utils/orderStatus';

const POLL_INTERVAL_MS = 20_000;

export default function OrderDetail() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const orderId = id ?? '';
  const syncOrderStatus = useActiveOrderLocationStore((s) => s.syncOrderStatus);

  const [order, setOrder] = useState<OrderSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  // Modify form
  const orderAddOns = useMenuOrderAddOns();
  const menuStatus = useMenuStore((s) => s.status);
  const loadMenu = useMenuStore((s) => s.load);
  const [selectedAddOns, setSelectedAddOns] = useState<ReadonlySet<string>>(new Set());
  const [instructions, setInstructions] = useState('');
  const [modifying, setModifying] = useState(false);
  const [modifyNotice, setModifyNotice] = useState<string | null>(null);

  // Cancel form
  const [pin, setPin] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelNotice, setCancelNotice] = useState<string | null>(null);

  // Guide lines for swipe-to-peek; silent if it fails.
  useEnsureCodebook();

  useEffect(() => {
    if (menuStatus === 'idle') loadMenu();
  }, [menuStatus, loadMenu]);

  /** Fetch current status. `quiet` skips the spinner/error for background polls. */
  const refresh = useCallback(
    async (quiet = false) => {
      if (!orderId) return;
      if (!quiet) setLoading(true);
      try {
        const next = await orderService.getOrderStatus(orderId);
        setOrder(next);
        setLoadError(false);
        syncOrderStatus(orderId, next.status);
      } catch {
        if (!quiet) setLoadError(true);
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [orderId]
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Quiet background poll while the order is still active.
  const active = order ? !isCancelled(order.status) && statusStep(order.status) < 3 : false;
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => refreshRef.current(true), POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [active]);

  const toggleAddOn = (code: string) => {
    setSelectedAddOns((prev) => {
      const next = new Set(prev);
      next.has(code) ? next.delete(code) : next.add(code);
      return next;
    });
  };

  const canSubmitModify =
    !modifying && (selectedAddOns.size > 0 || instructions.trim().length > 0);

  const handleModify = async () => {
    if (!canSubmitModify) return;
    setModifying(true);
    setModifyNotice(null);
    try {
      const updated = await orderService.modifyOrder(orderId, {
        addOns: [...selectedAddOns],
        instructions: instructions.trim(),
      });
      setOrder(updated);
      setSelectedAddOns(new Set());
      setInstructions('');
      setModifyNotice('Your order has been updated.');
    } catch {
      setModifyNotice("We couldn't update your order. Please try again.");
    } finally {
      setModifying(false);
    }
  };

  const canSubmitCancel = !cancelling && pin.trim().length >= 4;

  const handleCancel = async () => {
    if (!canSubmitCancel) return;
    setCancelling(true);
    setCancelNotice(null);
    try {
      // The PIN is forwarded verbatim; the app does not interpret it.
      const result = await orderService.cancelOrder(orderId, pin.trim());
      setPin('');
      setCancelNotice(result.message);
      refresh(true);
    } catch {
      setCancelNotice("We couldn't process that request. Please try again.");
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  }

  if (loadError || !order) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <View style={[styles.emptyIcon, { backgroundColor: theme.accentSoft }]}>
          <Icon name="exclamationmark.triangle.fill" size={28} color="accent" />
        </View>
        <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
          We couldn&apos;t load this order right now.
        </Text>
        <Button variant="secondary" onPress={() => refresh()}>
          <Button.Text>Try again</Button.Text>
        </Button>
      </View>
    );
  }

  const step = statusStep(order.status);
  const cancelled = isCancelled(order.status);
  const modifiable = canModify(order.status);

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + Spacing.six },
        ]}
      >
        {/* Status */}
        <Card padded style={styles.block}>
          <Text style={[styles.status, { color: theme.text }]}>
            {statusLabel(order.status)}
          </Text>
          <Text style={[styles.message, { color: theme.textSecondary }]}>
            {order.displayMessage}
          </Text>
          <View style={styles.metaRow}>
            {!cancelled && order.driverEtaMinutes > 0 ? (
              <Text style={[styles.meta, { color: theme.text }]}>
                Arriving in ~{order.driverEtaMinutes} min
              </Text>
            ) : null}
            <Text style={[styles.metaMuted, { color: theme.muted }]}>
              Updated {formatWhen(order.updatedAt)}
            </Text>
          </View>

          {!cancelled ? (
            <View style={styles.steps}>
              {ORDER_STEPS.map((label, i) => {
                const done = step >= 0 && i <= step;
                return (
                  <View key={label} style={styles.step}>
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
                        {
                          color: done ? theme.text : theme.muted,
                          fontWeight: done ? '700' : '500',
                        },
                      ]}
                    >
                      {label}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : null}

          <Text style={[styles.ref, { color: theme.muted }]}>
            Order #{order.orderId.slice(0, 8).toUpperCase()}
          </Text>
        </Card>

        {/* Modify */}
        {modifiable ? (
          <View style={styles.block}>
            <SectionLabel>ADD TO THIS ORDER</SectionLabel>
            {orderAddOns.length > 0 ? (
              <View style={styles.rows}>
                {orderAddOns.map((o) => (
                  <OptionPeekRow
                    key={o.code}
                    option={o}
                    selected={selectedAddOns.has(o.code)}
                    onToggle={() => toggleAddOn(o.code)}
                  />
                ))}
              </View>
            ) : null}
            <TextField
              label="Update notes for the kitchen"
              testID="order-modify-notes"
              value={instructions}
              onChangeText={setInstructions}
              placeholder="Add a note…"
              multiline
              style={styles.notes}
            />
            {modifyNotice ? (
              <Text style={[styles.notice, { color: theme.textSecondary }]}>
                {modifyNotice}
              </Text>
            ) : null}
            <Button
              variant="secondary"
              loading={modifying}
              disabled={!canSubmitModify}
              onPress={handleModify}
              testID="order-modify-submit"
            >
              <Button.Text>Update order</Button.Text>
            </Button>
          </View>
        ) : null}

        {/* Cancel */}
        {!cancelled ? (
          <Card padded style={styles.block}>
            <Text style={[styles.cancelTitle, { color: theme.text }]}>
              Cancel this order
            </Text>
            <Text style={[styles.message, { color: theme.textSecondary }]}>
              Enter your account PIN to confirm cancellation.
            </Text>
            <TextField
              label="Account PIN"
              testID="order-cancel-pin"
              value={pin}
              onChangeText={setPin}
              placeholder="••••"
              keyboardType="number-pad"
              secureTextEntry
              autoComplete="off"
              maxLength={8}
            />
            {cancelNotice ? (
              <Text style={[styles.notice, { color: theme.textSecondary }]}>
                {cancelNotice}
              </Text>
            ) : null}
            <Button
              variant="secondary"
              loading={cancelling}
              disabled={!canSubmitCancel}
              onPress={handleCancel}
              testID="order-cancel-submit"
            >
              <Button.Text>Cancel order</Button.Text>
            </Button>
          </Card>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { padding: Spacing.four, gap: Spacing.four },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: { fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 260 },
  block: { gap: Spacing.three },
  status: { fontSize: 24, fontWeight: '800' },
  message: { fontSize: 15, lineHeight: 21 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  meta: { fontSize: 15, fontWeight: '700' },
  metaMuted: { fontSize: 13, fontWeight: '500' },
  steps: { gap: Spacing.three, marginTop: Spacing.one },
  step: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  dot: { width: 16, height: 16, borderRadius: Radii.pill, borderWidth: 2 },
  stepLabel: { fontSize: 15 },
  ref: { fontSize: 12, fontWeight: '700', marginTop: Spacing.one },
  rows: { gap: Spacing.two },
  notes: { minHeight: 72, textAlignVertical: 'top', paddingTop: Spacing.two },
  cancelTitle: { fontSize: 18, fontWeight: '800' },
  notice: { fontSize: 14, fontWeight: '600' },
});
