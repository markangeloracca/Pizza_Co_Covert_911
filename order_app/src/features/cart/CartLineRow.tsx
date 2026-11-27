import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, Icon, QuantityStepper } from '@/components/ui';
import { FOOD_BLURHASH, Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CartLine } from '@/types/order';
import { formatCents } from '@/utils/money';

interface CartLineRowProps {
  line: CartLine;
  onChangeQuantity: (lineId: string, quantity: number) => void;
  onRemove: (lineId: string) => void;
}

/** "Large · Stuffed Crust · Veggies Topping" — names captured on the line. */
function lineSummary(line: CartLine): string {
  return [line.sizeName, line.crustName, ...line.addOnNames, ...line.extraNames]
    .filter(Boolean)
    .join(' · ');
}

export function CartLineRow({ line, onChangeQuantity, onRemove }: CartLineRowProps) {
  const theme = useTheme();
  const summary = lineSummary(line);

  return (
    <Card style={styles.card} testID={`cart-line-${line.menuItemId}`}>
      <View style={styles.row}>
        <Image
          source={{ uri: line.imageUrl }}
          placeholder={{ blurhash: FOOD_BLURHASH }}
          contentFit="cover"
          transition={200}
          recyclingKey={line.lineId}
          style={[styles.image, { backgroundColor: theme.backgroundElement }]}
        />

        <View style={styles.info}>
          <View style={styles.titleRow}>
            <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
              {line.name}
            </Text>
            <Pressable
              onPress={() => onRemove(line.lineId)}
              testID={`cart-line-${line.menuItemId}-remove`}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${line.name}`}
            >
              <Icon name="xmark.circle.fill" size={20} color="muted" />
            </Pressable>
          </View>

          {summary ? (
            <Text style={[styles.summary, { color: theme.textSecondary }]} numberOfLines={2}>
              {summary}
            </Text>
          ) : null}

          <View style={styles.bottom}>
            <QuantityStepper
              value={line.quantity}
              min={0}
              onChange={(q) => onChangeQuantity(line.lineId, q)}
            />
            <Text style={[styles.price, { color: theme.text }]}>
              {formatCents(line.unitPriceCents * line.quantity)}
            </Text>
          </View>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: Spacing.three },
  row: { flexDirection: 'row', padding: Spacing.two, gap: Spacing.three },
  image: {
    width: 88,
    height: 88,
    borderRadius: Radii.lg,
    borderCurve: 'continuous',
  },
  info: { flex: 1, gap: 6, paddingVertical: 2, paddingRight: Spacing.two },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  name: { flex: 1, fontSize: 16, fontWeight: '800' },
  summary: { fontSize: 13, lineHeight: 18 },
  bottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 'auto',
  },
  price: { fontSize: 16, fontWeight: '800' },
});
