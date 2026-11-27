import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Icon, type IconName } from './Icon';

interface SelectableRowProps {
  icon: IconName;
  label: string;
  priceLabel?: string;
  selected: boolean;
  onToggle: () => void;
  /** Stable automation handle (E2E tests). */
  testID?: string;
}

/**
 * The "Gourmet Additions" row from the reference: an SF Symbol tile, label,
 * optional price, and a check circle on the right. Toggles a modifier on/off.
 */
export function SelectableRow({
  icon,
  label,
  priceLabel,
  selected,
  onToggle,
  testID,
}: SelectableRowProps) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onToggle}
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: selected ? theme.accentSoft : theme.backgroundElement,
          borderColor: selected ? theme.accent : 'transparent',
        },
        pressed ? styles.pressed : null,
      ]}
    >
      <View style={[styles.glyphTile, { backgroundColor: theme.card }]}>
        <Icon name={icon} size={24} color={selected ? 'accent' : 'textSecondary'} />
      </View>

      <View style={styles.labelWrap}>
        <Text style={[styles.label, { color: theme.text }]} numberOfLines={2}>
          {label}
        </Text>
        {priceLabel ? (
          <Text style={[styles.price, { color: theme.textSecondary }]}>
            {priceLabel}
          </Text>
        ) : null}
      </View>

      <View
        style={[
          styles.check,
          {
            backgroundColor: selected ? theme.accent : 'transparent',
            borderColor: selected ? theme.accent : theme.muted,
          },
        ]}
      >
        {selected ? <Icon name="checkmark" size={14} color="onAccent" weight="bold" /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.two,
    paddingRight: Spacing.three,
    borderRadius: Radii.lg,
    borderCurve: 'continuous',
    borderWidth: 1.5,
  },
  pressed: { opacity: 0.85 },
  glyphTile: {
    width: 52,
    height: 52,
    borderRadius: Radii.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelWrap: { flex: 1, gap: 2 },
  label: { fontSize: 15, fontWeight: '700' },
  price: { fontSize: 13, fontWeight: '600' },
  check: {
    width: 26,
    height: 26,
    borderRadius: Radii.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
