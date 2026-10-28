/**
 * GlassSurface — Apple Liquid Glass with a graceful fallback.
 *
 * On iOS 26+ this is a real `GlassView` (expo-glass-effect): the content
 * behind it refracts and blurs like the system tab bar and Control Center.
 * Everywhere else `isLiquidGlassAvailable()` is false, so we render a solid,
 * theme-aware card with a hairline border instead — the layout is identical.
 *
 * Use it for surfaces that float over scrolling content: sticky cart /
 * checkout bars, floating actions, headers.
 */

import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

const GLASS_AVAILABLE = isLiquidGlassAvailable();

interface GlassSurfaceProps {
  children: React.ReactNode;
  /** 'regular' frosts the background; 'clear' is more transparent. */
  glassEffectStyle?: 'regular' | 'clear';
  style?: StyleProp<ViewStyle>;
}

export function GlassSurface({
  children,
  glassEffectStyle = 'regular',
  style,
}: GlassSurfaceProps) {
  const theme = useTheme();

  if (GLASS_AVAILABLE) {
    return (
      <GlassView glassEffectStyle={glassEffectStyle} style={style}>
        {children}
      </GlassView>
    );
  }

  return (
    <View
      style={[
        styles.fallback,
        {
          backgroundColor: theme.card,
          borderColor: theme.border,
          boxShadow: `0 -6px 24px ${theme.background}88`,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Whether real Liquid Glass is rendering (for callers that want to adapt). */
export const liquidGlassAvailable = GLASS_AVAILABLE;

const styles = StyleSheet.create({
  fallback: {
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderCurve: 'continuous',
  },
});
