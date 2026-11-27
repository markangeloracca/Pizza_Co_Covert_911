import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';

import { Button, Card, Icon, PeekRow } from '@/components/ui';
import { FOOD_BLURHASH, Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useGuide } from '@/store/codebook';
import type { MenuItem } from '@/types/menu';
import { formatCents } from '@/utils/money';

interface MenuItemCardProps {
  item: MenuItem;
  /** Open the customize screen for size / crust / add-ons. */
  onOpen: (id: string) => void;
  /** Called when this card's note is peeked. Must be stable (list item). */
  onPeekOpen?: () => void;
  /** Ring this card, for when a hint is referring to it. */
  highlighted?: boolean;
}

/**
 * Menu list item. Kept lightweight (one image, no local state) so the
 * FlashList stays smooth. Memoization is handled by the React Compiler.
 *
 * A pizza must be configured (size + crust) before it can be added, so the
 * card routes into the customize screen rather than quick-adding.
 *
 * Wrapped in `PeekRow`: swiping the card aside reveals the item's one-line
 * guide note for customers who aren't sure what to pick. Items without a note
 * get no gesture and look exactly as before.
 */
export function MenuItemCard({
  item,
  onOpen,
  onPeekOpen,
  highlighted,
}: MenuItemCardProps) {
  const theme = useTheme();
  const guide = useGuide(item.id);

  return (
    <PeekRow
      guide={guide}
      resetKey={item.id}
      onPeekOpen={onPeekOpen}
      highlighted={highlighted}
      style={styles.card}
    >
      <Card elevated={false}>
        <Pressable
          onPress={() => onOpen(item.id)}
          testID={`menu-item-${item.id}`}
          accessibilityRole="button"
          accessibilityLabel={`Customize ${item.name}`}
          style={styles.body}
        >
          <Image
            source={{ uri: item.imageUrl }}
            placeholder={{ blurhash: FOOD_BLURHASH }}
            contentFit="cover"
            transition={220}
            cachePolicy="memory-disk"
            recyclingKey={item.id}
            style={[styles.image, { backgroundColor: theme.backgroundElement }]}
          />

          <View style={styles.info}>
            <Text style={[styles.name, { color: theme.text }]} numberOfLines={2}>
              {item.name}
            </Text>
            <Text style={[styles.desc, { color: theme.textSecondary }]} numberOfLines={2}>
              {item.description}
            </Text>
            <Text style={[styles.price, { color: theme.text }]}>
              {`From ${formatCents(item.basePriceCents)}`}
            </Text>
          </View>
        </Pressable>

        <View style={[styles.actions, { borderTopColor: theme.border }]}>
          <Button
            size="sm"
            onPress={() => onOpen(item.id)}
            style={styles.addBtn}
            testID={`menu-item-${item.id}-choose`}
          >
            <Button.Icon>
              <Icon name="slider.horizontal.3" size={15} color="onAccent" weight="bold" />
            </Button.Icon>
            <Button.Text>Choose options</Button.Text>
          </Button>
        </View>
      </Card>
    </PeekRow>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: Spacing.three },
  body: { flexDirection: 'row', padding: Spacing.three, gap: Spacing.three },
  image: {
    width: 104,
    height: 104,
    borderRadius: Radii.lg,
    borderCurve: 'continuous',
  },
  info: { flex: 1, gap: 6 },
  name: { fontSize: 17, fontWeight: '800', lineHeight: 22 },
  desc: { fontSize: 14, lineHeight: 19 },
  price: { fontSize: 16, fontWeight: '800', marginTop: 'auto' },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  addBtn: { flex: 1 },
});
