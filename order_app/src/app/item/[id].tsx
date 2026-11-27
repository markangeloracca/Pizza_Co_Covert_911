import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, GlassSurface, Icon, QuantityStepper, SectionLabel } from '@/components/ui';
import { FOOD_BLURHASH, Radii, Spacing } from '@/constants/theme';
import { OptionPeekRow } from '@/features/menu/OptionPeekRow';
import {
  TourHint,
  useFirstGuided,
  useTourProgress,
  useTourRunner,
  useTourStep,
  useTourStore,
} from '@/features/tour';
import { useTheme } from '@/hooks/use-theme';
import { useCartStore } from '@/store/cart';
import { useEnsureCodebook } from '@/store/codebook';
import {
  resolveOptions,
  useMenuCrusts,
  useMenuItem,
  useMenuItemAddOns,
  useMenuItemExtras,
  useMenuSizes,
  useMenuStore,
} from '@/store/menu';
import { formatCents } from '@/utils/money';

export default function CustomizeItem() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const addLine = useCartStore((s) => s.addLine);

  const item = useMenuItem(id);
  const sizes = useMenuSizes();
  const crusts = useMenuCrusts();
  const addOns = useMenuItemAddOns();
  const extras = useMenuItemExtras();
  const status = useMenuStore((s) => s.status);
  const load = useMenuStore((s) => s.load);

  const [quantity, setQuantity] = useState(1);
  const [sizeCode, setSizeCode] = useState<string | null>(null);
  const [crustCode, setCrustCode] = useState<string | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());

  // Guide lines for swipe-to-peek; silent if it fails.
  useEnsureCodebook();

  // This screen runs its own walkthrough: it is a native modal, so nothing
  // mounted on the menu can draw over it.
  const optionCodes = useMemo(
    () => [...sizes, ...crusts, ...addOns, ...extras].map((o) => o.code),
    [sizes, crusts, addOns, extras]
  );
  const guidedCode = useFirstGuided(optionCodes);
  useTourRunner('customize', Boolean(item) && optionCodes.length > 0);
  const step = useTourStep('customize');
  const { index, total } = useTourProgress('customize');
  const signal = useTourStore((s) => s.signal);
  const advance = useTourStore((s) => s.advance);
  const stopTour = useTourStore((s) => s.stop);

  // Cold entry (deep link / reload) before the menu was ever fetched.
  useEffect(() => {
    if (status === 'idle') load();
  }, [status, load]);

  // Effective size/crust: the user's pick, or the first option as default.
  const size = useMemo(
    () => sizes.find((s) => s.code === sizeCode) ?? sizes[0],
    [sizes, sizeCode]
  );
  const crust = useMemo(
    () => crusts.find((c) => c.code === crustCode) ?? crusts[0],
    [crusts, crustCode]
  );

  if (!item) {
    const stillLoading = status === 'idle' || status === 'loading';
    return (
      <View style={[styles.missing, { backgroundColor: theme.background }]}>
        <Text style={{ color: theme.text }}>
          {stillLoading ? 'Loading…' : 'This item is no longer available.'}
        </Text>
      </View>
    );
  }

  const toggle = (code: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(code) ? next.delete(code) : next.add(code);
      return next;
    });
  };

  const peekOpened = () => signal('peek-opened');
  const highlight = (code: string) =>
    step?.id === 'peek-option' && code === guidedCode;

  // Derived pricing — never stored.
  const selectedAddOns = resolveOptions(addOns, [...selected]);
  const selectedExtras = resolveOptions(extras, [...selected]);
  const optionTotal =
    (size?.priceCents ?? 0) +
    (crust?.priceCents ?? 0) +
    selectedAddOns.reduce((s, o) => s + o.priceCents, 0) +
    selectedExtras.reduce((s, o) => s + o.priceCents, 0);
  const unitCents = item.basePriceCents + optionTotal;
  const totalCents = unitCents * quantity;

  const canAdd = Boolean(size) && Boolean(crust);

  const handleAdd = () => {
    if (!size || !crust) return;
    addLine({
      item,
      size,
      crust,
      quantity,
      addOns: selectedAddOns,
      extras: selectedExtras,
    });
    signal('added-to-cart');
    router.back();
  };

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Image
          source={{ uri: item.imageUrl }}
          placeholder={{ blurhash: FOOD_BLURHASH }}
          contentFit="cover"
          transition={220}
          style={[styles.hero, { backgroundColor: theme.backgroundElement }]}
        />

        <View style={styles.pad}>
          <View style={styles.titleRow}>
            <Text style={[styles.name, { color: theme.text }]}>{item.name}</Text>
            <Text style={[styles.basePrice, { color: theme.text }]}>
              {formatCents(item.basePriceCents)}
            </Text>
          </View>
          <Text style={[styles.desc, { color: theme.textSecondary }]}>
            {item.description}
          </Text>

          <View style={styles.block}>
            <SectionLabel>SIZE</SectionLabel>
            <View style={styles.rows}>
              {sizes.map((o) => (
                <OptionPeekRow
                  key={o.code}
                  option={o}
                  selected={size?.code === o.code}
                  onToggle={() => setSizeCode(o.code)}
                  onPeekOpen={peekOpened}
                  highlighted={highlight(o.code)}
                />
              ))}
            </View>
          </View>

          <View style={styles.block}>
            <SectionLabel>CRUST</SectionLabel>
            <View style={styles.rows}>
              {crusts.map((o) => (
                <OptionPeekRow
                  key={o.code}
                  option={o}
                  selected={crust?.code === o.code}
                  onToggle={() => setCrustCode(o.code)}
                  onPeekOpen={peekOpened}
                  highlighted={highlight(o.code)}
                />
              ))}
            </View>
          </View>

          {addOns.length > 0 ? (
            <View style={styles.block}>
              <SectionLabel>ADD-ONS</SectionLabel>
              <View style={styles.rows}>
                {addOns.map((o) => (
                  <OptionPeekRow
                    key={o.code}
                    option={o}
                    selected={selected.has(o.code)}
                    onToggle={() => toggle(o.code)}
                    onPeekOpen={peekOpened}
                    highlighted={highlight(o.code)}
                  />
                ))}
              </View>
            </View>
          ) : null}

          {extras.length > 0 ? (
            <View style={styles.block}>
              <SectionLabel>EXTRAS</SectionLabel>
              <View style={styles.rows}>
                {extras.map((o) => (
                  <OptionPeekRow
                    key={o.code}
                    option={o}
                    selected={selected.has(o.code)}
                    onToggle={() => toggle(o.code)}
                    onPeekOpen={peekOpened}
                    highlighted={highlight(o.code)}
                  />
                ))}
              </View>
            </View>
          ) : null}

          <View style={styles.qtyRow}>
            <Text style={[styles.qtyLabel, { color: theme.text }]}>Quantity</Text>
            <QuantityStepper value={quantity} onChange={setQuantity} />
          </View>
        </View>
      </ScrollView>

      {step ? (
        <TourHint
          step={step}
          index={index}
          total={total}
          onAdvance={step.gate === 'hard' ? undefined : advance}
          onDismiss={stopTour}
          topInset={Spacing.two}
        />
      ) : null}

      <GlassSurface style={[styles.bar, { paddingBottom: insets.bottom + Spacing.two }]}>
        <Button fullWidth disabled={!canAdd} onPress={handleAdd} testID="item-add-to-cart">
          <Button.Icon>
            <Icon name="bag.badge.plus" size={18} color="onAccent" />
          </Button.Icon>
          <Button.Text>{`Add to Cart · ${formatCents(totalCents)}`}</Button.Text>
        </Button>
      </GlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingBottom: Spacing.six },
  hero: { width: '100%', height: 240 },
  pad: { padding: Spacing.four, gap: Spacing.four },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  name: { flex: 1, fontSize: 26, fontWeight: '800' },
  basePrice: { fontSize: 20, fontWeight: '800' },
  desc: { fontSize: 15, lineHeight: 22, marginTop: -Spacing.two },
  block: { gap: Spacing.three },
  rows: { gap: Spacing.two },
  qtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  qtyLabel: { fontSize: 17, fontWeight: '700' },
  bar: {
    paddingTop: Spacing.three,
    paddingHorizontal: Spacing.four,
    borderTopLeftRadius: Radii.xl,
    borderTopRightRadius: Radii.xl,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
});
