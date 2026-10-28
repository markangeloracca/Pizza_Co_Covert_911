import { StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Centered divider label, e.g. "GOURMET ADDITIONS". */
export function SectionLabel({ children }: { children: string }) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      <View style={[styles.line, { backgroundColor: theme.border }]} />
      <Text style={[styles.text, { color: theme.textSecondary }]}>{children}</Text>
      <View style={[styles.line, { backgroundColor: theme.border }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  line: { flex: 1, height: StyleSheet.hairlineWidth * 2 },
  text: { fontSize: 13, fontWeight: '700', letterSpacing: 1.2 },
});
