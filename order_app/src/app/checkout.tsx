import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { orderService } from '@/api';
import { Button, Card, GlassSurface, Icon, SectionLabel, TextField } from '@/components/ui';
import { Radii, Spacing } from '@/constants/theme';
import {
  AddressSearchField,
  type ResolvedAddress,
} from '@/features/checkout/address-search';
import { LocationPicker, type PickedLocation } from '@/features/checkout/LocationPicker';
import { SavedAddressOption } from '@/features/checkout/SavedAddressOption';
import { OptionPeekRow } from '@/features/menu/OptionPeekRow';
import { useTheme } from '@/hooks/use-theme';
import { useActiveOrderLocationStore } from '@/store/activeOrderLocation';
import { toOrderItems, useCartStore, useCartSubtotal } from '@/store/cart';
import { useEnsureCodebook } from '@/store/codebook';
import { resolveOptions, useMenuOrderAddOns, useMenuStore } from '@/store/menu';
import { useIsSignedIn, useSessionStore } from '@/store/session';
import type { OrderDraft } from '@/types/order';
import { formatCents } from '@/utils/money';

const DELIVERY_FEE_CENTS = 299;
/** Accuracy (m) attributed to a coordinate derived from a typed address. */
const ADDRESS_ACCURACY_M = 100;

/** Best-effort forward geocode of a typed address → a coordinate. */
async function geocodeAddress(address: string): Promise<PickedLocation | null> {
  try {
    const [first] = await Location.geocodeAsync(address);
    if (!first) return null;
    return {
      latitude: first.latitude,
      longitude: first.longitude,
      accuracy: first.accuracy ?? ADDRESS_ACCURACY_M,
      address,
    };
  } catch {
    return null;
  }
}

export default function Checkout() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const lines = useCartStore((s) => s.lines);
  const clear = useCartStore((s) => s.clear);
  const subtotal = useCartSubtotal();
  const signedIn = useIsSignedIn();
  const savedAddress = useSessionStore((s) => s.user?.savedAddress ?? null);
  const startTrackingOrder = useActiveOrderLocationStore(
    (s) => s.startTrackingOrder
  );

  const orderAddOns = useMenuOrderAddOns();
  const menuStatus = useMenuStore((s) => s.status);
  const loadMenu = useMenuStore((s) => s.load);

  const [address, setAddress] = useState('');
  const [unit, setUnit] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedAddOns, setSelectedAddOns] = useState<ReadonlySet<string>>(new Set());
  const [picked, setPicked] = useState<PickedLocation | null>(null);
  // A coordinate pushed down to the map so it can recentre the pin when the
  // customer edits the address field by hand (field → map). A fresh object is
  // set on every blur so the picker re-centres even on the same text.
  const [focusPoint, setFocusPoint] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  // Components of the chosen suggestion, shown back as confirmation.
  const [addressParts, setAddressParts] = useState<ResolvedAddress | null>(null);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Guide lines for swipe-to-peek; silent if it fails.
  useEnsureCodebook();

  // True while the customer is typing an address, as reported by the field.
  const searchingAddress = useRef(false);
  const handleAddressSearching = useCallback((searching: boolean) => {
    searchingAddress.current = searching;
  }, []);

  // Map → field. The pin owns the delivery point, so the field follows it —
  // except while the customer is typing, since a reverse-geocode can land
  // seconds later and would overwrite them. (Web reports no address at all.)
  const handlePicked = useCallback((loc: PickedLocation) => {
    setPicked(loc);
    if (loc.address && !searchingAddress.current) setAddress(loc.address);
  }, []);

  // Account → field. The saved address is only text, so it still needs a
  // coordinate; without one the pin simply stays where it is.
  const handleUseSavedAddress = useCallback(async () => {
    if (!savedAddress) return;
    setAddress(savedAddress);
    setAddressParts(null);
    const fix = await geocodeAddress(savedAddress);
    if (!fix) return;
    setPicked(fix);
    setFocusPoint({ latitude: fix.latitude, longitude: fix.longitude });
  }, [savedAddress]);

  // Field → map. A chosen suggestion already carries its coordinate, so the
  // pin can move without a geocode; the picker then reports back through
  // handlePicked, keeping the point and the label in step.
  const handleAddressSelected = useCallback((resolved: ResolvedAddress) => {
    setAddressParts(resolved);
    setPicked({
      latitude: resolved.latitude,
      longitude: resolved.longitude,
      accuracy: resolved.accuracy,
      address: resolved.formattedAddress,
    });
    setFocusPoint({ latitude: resolved.latitude, longitude: resolved.longitude });
  }, []);

  // Order-level add-ons come from the catalog; ensure it is loaded.
  useEffect(() => {
    if (menuStatus === 'idle') loadMenu();
  }, [menuStatus, loadMenu]);

  const toggleAddOn = (code: string) => {
    setSelectedAddOns((prev) => {
      const next = new Set(prev);
      next.has(code) ? next.delete(code) : next.add(code);
      return next;
    });
  };

  const chosenAddOns = resolveOptions(orderAddOns, [...selectedAddOns]);
  const addOnTotal = chosenAddOns.reduce((s, o) => s + o.priceCents, 0);
  const total = subtotal + addOnTotal + DELIVERY_FEE_CENTS;

  const canPlace = address.trim().length > 4 && lines.length > 0 && signedIn && !placing;

  const handlePlaceOrder = async () => {
    if (!canPlace) return;
    setPlacing(true);
    setError(null);
    try {
      // Always send a real coordinate: prefer the picked fix, otherwise derive
      // one from the typed address so an order is never placed without a point
      // the downstream map can use. If neither resolves, we stop and ask —
      // quietly, as an ordinary address prompt — rather than send a bogus point.
      const fix = picked ?? (await geocodeAddress(address.trim()));
      if (!fix) {
        setError("We couldn't find that address. Please check it and try again.");
        return;
      }
      const draft: OrderDraft = {
        orderType: 'DELIVERY',
        location: {
          latitude: fix.latitude,
          longitude: fix.longitude,
          accuracy: fix.accuracy,
          address: address.trim(),
          unit: unit.trim() || undefined,
          accessCode: accessCode.trim() || undefined,
        },
        items: toOrderItems(lines),
        addOns: [...selectedAddOns],
        instructions: notes.trim(),
      };
      const placed = await orderService.placeOrder(draft);
      startTrackingOrder(placed.orderId);
      clear();
      router.replace({
        pathname: '/confirmation',
        params: {
          orderId: placed.orderId,
          eta: `${placed.estimatedDeliveryMinutes} min`,
        },
      });
    } catch {
      // Ordinary ordering error — no backend/internal detail (covertness rule).
      setError("We couldn't place your order. Please try again.");
    } finally {
      setPlacing(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scroll}
      >
        <Text style={[styles.section, { color: theme.text }]}>Delivery details</Text>

        <AddressSearchField
          label="Delivery address"
          value={address}
          onChangeText={setAddress}
          onSelect={handleAddressSelected}
          onSearchingChange={handleAddressSearching}
          placeholder="Start typing your address…"
          testID="checkout-address"
        />
        {savedAddress ? (
          <SavedAddressOption
            address={savedAddress}
            inUse={address.trim() === savedAddress}
            onUse={handleUseSavedAddress}
          />
        ) : null}
        {addressParts ? (
          <Text style={[styles.addressParts, { color: theme.textSecondary }]}>
            {[addressParts.city, addressParts.region, addressParts.postalCode]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        ) : null}
        <View style={styles.inlineRow}>
          <View style={styles.inlineField}>
            <TextField
              label="Unit (optional)"
              testID="checkout-unit"
              value={unit}
              onChangeText={setUnit}
              placeholder="Apt 4B"
            />
          </View>
          <View style={styles.inlineField}>
            <TextField
              label="Buzzer / access (optional)"
              testID="checkout-access-code"
              value={accessCode}
              onChangeText={setAccessCode}
              placeholder="#1234"
            />
          </View>
        </View>

        <LocationPicker onChange={handlePicked} focusPoint={focusPoint} />

        <TextField
          label="Notes for the kitchen (optional)"
          testID="checkout-notes"
          value={notes}
          onChangeText={setNotes}
          placeholder="Ring the doorbell, leave at door…"
          multiline
          style={styles.notes}
        />

        {orderAddOns.length > 0 ? (
          <View style={styles.block}>
            <SectionLabel>ADD TO YOUR ORDER</SectionLabel>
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
          </View>
        ) : null}

        <Card padded style={styles.summary}>
          <Row label="Subtotal" value={formatCents(subtotal)} theme={theme} />
          {addOnTotal > 0 ? (
            <Row label="Add-ons" value={formatCents(addOnTotal)} theme={theme} />
          ) : null}
          <Row label="Delivery fee" value={formatCents(DELIVERY_FEE_CENTS)} theme={theme} />
          <View style={[styles.divider, { backgroundColor: theme.border }]} />
          <Row label="Total" value={formatCents(total)} theme={theme} emphasized />
        </Card>

        {error ? (
          <Text testID="checkout-error" style={[styles.error, { color: theme.danger }]}>
            {error}
          </Text>
        ) : null}
      </ScrollView>

      <GlassSurface style={[styles.bar, { paddingBottom: insets.bottom + Spacing.two }]}>
        <Button
          fullWidth
          loading={placing}
          disabled={!canPlace}
          onPress={handlePlaceOrder}
          testID="checkout-place-order"
        >
          <Button.Icon>
            <Icon name="checkmark.circle.fill" size={18} color="onAccent" />
          </Button.Icon>
          <Button.Text>{`Place Order · ${formatCents(total)}`}</Button.Text>
        </Button>
      </GlassSurface>
    </KeyboardAvoidingView>
  );
}

function Row({
  label,
  value,
  theme,
  emphasized = false,
}: {
  label: string;
  value: string;
  theme: ReturnType<typeof useTheme>;
  emphasized?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Text
        style={[
          emphasized ? styles.rowLabelStrong : styles.rowLabel,
          { color: emphasized ? theme.text : theme.textSecondary },
        ]}
      >
        {label}
      </Text>
      <Text
        style={[
          emphasized ? styles.rowValueStrong : styles.rowValue,
          { color: theme.text },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { padding: Spacing.four, gap: Spacing.three },
  section: { fontSize: 20, fontWeight: '800' },
  addressParts: { fontSize: 13, fontWeight: '600', marginTop: -Spacing.two },
  inlineRow: { flexDirection: 'row', gap: Spacing.three },
  inlineField: { flex: 1 },
  notes: { minHeight: 80, textAlignVertical: 'top', paddingTop: Spacing.two },
  block: { gap: Spacing.three, marginTop: Spacing.one },
  rows: { gap: Spacing.two },
  summary: { gap: Spacing.two, marginTop: Spacing.one },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  rowLabel: { fontSize: 15, fontWeight: '500' },
  rowValue: { fontSize: 15, fontWeight: '700' },
  rowLabelStrong: { fontSize: 17, fontWeight: '800' },
  rowValueStrong: { fontSize: 18, fontWeight: '800' },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: Spacing.one },
  error: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
  bar: {
    paddingTop: Spacing.three,
    paddingHorizontal: Spacing.four,
    borderTopLeftRadius: Radii.xl,
    borderTopRightRadius: Radii.xl,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
});
