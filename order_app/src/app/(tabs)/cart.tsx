import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, GlassSurface, Icon } from '@/components/ui';
import { Radii, Spacing } from '@/constants/theme';
import { CartLineRow } from '@/features/cart/CartLineRow';
import { useTheme } from '@/hooks/use-theme';
import { useCartStore, useCartSubtotal } from '@/store/cart';
import { formatCents } from '@/utils/money';

export default function CartScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const lines = useCartStore((s) => s.lines);
  const setQuantity = useCartStore((s) => s.setQuantity);
  const removeLine = useCartStore((s) => s.removeLine);
  const subtotal = useCartSubtotal();

  const isEmpty = lines.length === 0;

  if (isEmpty) {
    return (
      <View
        style={[
          styles.empty,
          { backgroundColor: theme.background, paddingTop: insets.top + Spacing.six },
        ]}
      >
        <View style={[styles.emptyIcon, { backgroundColor: theme.accentSoft }]}>
          <Icon name="bag" size={40} color="accent" />
        </View>
        <Text style={[styles.emptyTitle, { color: theme.text }]}>Your cart is empty</Text>
        <Text style={[styles.emptyCopy, { color: theme.textSecondary }]}>
          Add a pizza from the menu to get started.
        </Text>
        <Button onPress={() => router.replace('/menu')}>
          <Button.Text>Browse Menu</Button.Text>
        </Button>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <FlashList
        data={lines}
        keyExtractor={(line) => line.lineId}
        renderItem={({ item }) => (
          <CartLineRow
            line={item}
            onChangeQuantity={setQuantity}
            onRemove={removeLine}
          />
        )}
        contentContainerStyle={{
          paddingTop: insets.top + Spacing.four,
          paddingHorizontal: Spacing.four,
          paddingBottom: Spacing.six * 2,
        }}
        ListHeaderComponent={
          <Text style={[styles.title, { color: theme.text }]}>Your Cart</Text>
        }
      />

      <GlassSurface style={[styles.summary, { paddingBottom: insets.bottom + Spacing.two }]}>
        <View style={styles.summaryRow}>
          <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>
            Subtotal
          </Text>
          <Text style={[styles.summaryValue, { color: theme.text }]}>
            {formatCents(subtotal)}
          </Text>
        </View>
        <Button fullWidth onPress={() => router.push('/checkout')} testID="cart-checkout">
          <Button.Text>Proceed to Checkout</Button.Text>
          <Button.Icon>
            <Icon name="arrow.right" size={17} color="onAccent" weight="bold" />
          </Button.Icon>
        </Button>
      </GlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  title: { fontSize: 28, fontWeight: '800', marginBottom: Spacing.three },
  summary: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: Spacing.three,
    paddingHorizontal: Spacing.four,
    borderTopLeftRadius: Radii.xl,
    borderTopRightRadius: Radii.xl,
    borderCurve: 'continuous',
    overflow: 'hidden',
    gap: Spacing.two,
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryLabel: { fontSize: 15, fontWeight: '600' },
  summaryValue: { fontSize: 18, fontWeight: '800' },
  empty: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
  },
  emptyIcon: {
    width: 96,
    height: 96,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.two,
  },
  emptyTitle: { fontSize: 22, fontWeight: '800' },
  emptyCopy: {
    fontSize: 15,
    textAlign: 'center',
    marginBottom: Spacing.three,
    lineHeight: 21,
  },
});
