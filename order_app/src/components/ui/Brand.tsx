import { StyleSheet, Text, View } from 'react-native';

import { Fonts, Radii } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Icon } from './Icon';

/** "Aura Pizza" wordmark with a serif title, matching the reference. */
export function Brand({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const theme = useTheme();
  const titleSize = size === 'lg' ? 40 : 26;
  const markSize = size === 'lg' ? 52 : 36;

  return (
    <View style={styles.row}>
      <View
        style={[
          styles.mark,
          { width: markSize, height: markSize, backgroundColor: theme.accent },
        ]}
      >
        <Icon name="fork.knife" size={markSize * 0.5} color="onAccent" weight="bold" />
      </View>
      <Text
        style={[
          styles.title,
          { color: theme.text, fontFamily: Fonts.serif, fontSize: titleSize },
        ]}
      >
        Aura Pizza
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mark: {
    borderRadius: Radii.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontWeight: '700', letterSpacing: 0.2 },
});
