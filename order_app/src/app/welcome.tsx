import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Brand, Button, Icon } from '@/components/ui';
import { MaxContentWidth, Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export default function Welcome() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View
        style={[
          styles.hero,
          {
            paddingTop: insets.top + Spacing.six,
            experimental_backgroundImage: `linear-gradient(160deg, ${theme.accentSoft}, ${theme.background})`,
          },
        ]}
      >
        <Brand size="lg" />
        <Text style={[styles.tagline, { color: theme.textSecondary }]}>
          Artisanal pizza, delivered with care.{'\n'}Fresh, fast, and made for you.
        </Text>
      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.four }]}>
        <View style={styles.dots}>
          <View style={[styles.dot, { backgroundColor: theme.accent }]} />
          <View style={[styles.dot, { backgroundColor: theme.border }]} />
          <View style={[styles.dot, { backgroundColor: theme.border }]} />
        </View>
        <Button fullWidth onPress={() => router.push('/sign-in')} testID="welcome-get-started">
          <Button.Text>Get Started</Button.Text>
          <Button.Icon>
            <Icon name="arrow.right" size={17} color="onAccent" weight="bold" />
          </Button.Icon>
        </Button>
        <Text style={[styles.legal, { color: theme.muted }]}>
          By continuing you agree to our Terms & Privacy Policy.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center' },
  hero: {
    flex: 1,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.four,
    paddingHorizontal: Spacing.four,
    borderBottomLeftRadius: Radii.xl,
    borderBottomRightRadius: Radii.xl,
    borderCurve: 'continuous',
  },
  tagline: { fontSize: 16, lineHeight: 24, textAlign: 'center', fontWeight: '500' },
  footer: {
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    gap: Spacing.three,
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.one },
  dot: { width: 8, height: 8, borderRadius: Radii.pill },
  legal: { fontSize: 12, textAlign: 'center' },
});
