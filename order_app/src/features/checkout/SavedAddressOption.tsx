/**
 * One-tap shortcut to the address on the customer's account. Knows nothing of
 * sessions or geocoding: it is handed an address and reports a tap.
 */

import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/ui';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface SavedAddressOptionProps {
  address: string;
  /** True when the field already holds this address. */
  inUse: boolean;
  onUse: () => void;
}

export function SavedAddressOption({ address, inUse, onUse }: SavedAddressOptionProps) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onUse}
      accessibilityRole="button"
      accessibilityState={{ selected: inUse }}
      accessibilityLabel={`Use saved address, ${address}`}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: inUse ? theme.accentSoft : theme.backgroundElement,
          borderColor: inUse ? theme.accent : 'transparent',
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={[styles.tile, { backgroundColor: theme.card }]}>
        <Icon name="house.fill" size={18} color={inUse ? 'accent' : 'textSecondary'} />
      </View>
      <View style={styles.text}>
        <Text style={[styles.label, { color: theme.textSecondary }]}>Saved address</Text>
        <Text numberOfLines={1} style={[styles.address, { color: theme.text }]}>
          {address}
        </Text>
      </View>
      {inUse ? <Icon name="checkmark.circle.fill" size={20} color="accent" /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radii.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  tile: {
    width: 34,
    height: 34,
    borderRadius: Radii.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  label: { fontSize: 12, fontWeight: '700' },
  address: { fontSize: 15, fontWeight: '600' },
});
