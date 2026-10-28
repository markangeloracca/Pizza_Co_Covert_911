import { View, StyleSheet, type ViewProps } from 'react-native';

import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export interface CardProps extends ViewProps {
  /** Subtle elevation via CSS box-shadow string (skill: ui-styling). */
  elevated?: boolean;
  padded?: boolean;
}

/** Themed surface used for menu items, cart lines, and panels. */
export function Card({ style, elevated = true, padded = false, ...rest }: CardProps) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.card, borderColor: theme.border },
        padded ? styles.padded : null,
        elevated ? styles.elevated : null,
        style,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radii.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  padded: { padding: Spacing.three },
  elevated: { boxShadow: '0 6px 20px rgba(17, 24, 39, 0.08)' },
});
