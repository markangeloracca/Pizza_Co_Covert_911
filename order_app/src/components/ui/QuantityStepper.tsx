import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Icon } from './Icon';

interface QuantityStepperProps {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
}

/** − [n] + control matching the reference design. */
export function QuantityStepper({
  value,
  onChange,
  min = 1,
  max = 99,
}: QuantityStepperProps) {
  const theme = useTheme();

  const dec = () => onChange(Math.max(min, value - 1));
  const inc = () => onChange(Math.min(max, value + 1));

  return (
    <View
      style={[
        styles.container,
        { borderColor: theme.border, backgroundColor: theme.card },
      ]}
    >
      <Pressable
        onPress={dec}
        disabled={value <= min}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Decrease quantity"
        testID="qty-decrease"
        style={[styles.btn, value <= min ? styles.btnDisabled : null]}
      >
        <Icon name="minus" size={16} color="text" weight="bold" />
      </Pressable>

      <Text style={[styles.value, { color: theme.text }]}>{value}</Text>

      <Pressable
        onPress={inc}
        disabled={value >= max}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Increase quantity"
        testID="qty-increase"
        style={[styles.btn, value >= max ? styles.btnDisabled : null]}
      >
        <Icon name="plus" size={16} color="text" weight="bold" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: Radii.md,
    borderCurve: 'continuous',
    paddingHorizontal: Spacing.one,
  },
  btn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  btnDisabled: { opacity: 0.35 },
  value: { minWidth: 24, textAlign: 'center', fontSize: 16, fontWeight: '700' },
});
