/**
 * Icon — a single, theme-aware icon primitive.
 *
 * Uses real SF Symbols via `expo-symbols` on iOS (the biggest lever for a
 * polished, non-"emoji" look). On Android/web, `SymbolView` renders its
 * `fallback`, so we draw a tinted dot of the same size — the layout never
 * shifts. Every screen imports icons from here, so swapping the Android
 * backend (e.g. to Material Symbols) later is a one-file change.
 */

import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import type { ThemeColor } from '@/constants/theme';

export type IconName = SymbolViewProps['name'];
export type IconWeight = SymbolViewProps['weight'];

interface IconProps {
  name: IconName;
  /** Point size (square). Defaults to 20. */
  size?: number;
  /** Theme color token, or an explicit color string. Defaults to `text`. */
  color?: ThemeColor | (string & {});
  weight?: IconWeight;
  /** SF Symbol rendering mode. Hierarchical reads cleaner than flat. */
  type?: SymbolViewProps['type'];
}

export function Icon({
  name,
  size = 20,
  color = 'text',
  weight = 'semibold',
  type = 'hierarchical',
}: IconProps) {
  const theme = useTheme();
  const tint = (color in theme ? theme[color as ThemeColor] : color) as string;

  return (
    <SymbolView
      name={name}
      size={size}
      tintColor={tint}
      weight={weight}
      type={type}
      resizeMode="scaleAspectFit"
      fallback={
        <View
          style={{
            width: size * 0.7,
            height: size * 0.7,
            borderRadius: size,
            backgroundColor: tint,
            opacity: 0.9,
          }}
        />
      }
    />
  );
}
