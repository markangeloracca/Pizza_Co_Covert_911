/**
 * Design tokens for Aura Pizza.
 *
 * Single source of truth for color, spacing, radius, and typography.
 * Every color is defined for BOTH light and dark so the UI adapts to the
 * system appearance with no hardcoded colors in components.
 *
 * NOTE (covertness): nothing in here references the app's real purpose. These
 * are ordinary pizza-app design tokens and nothing more.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    // Core (kept backward-compatible with the Expo template)
    text: '#1A1D21',
    background: '#F7F7F9',
    backgroundElement: '#EEF1F6',
    backgroundSelected: '#E3E9F2',
    textSecondary: '#5B6470',

    // Extended palette
    card: '#FFFFFF',
    border: '#E7E9EE',
    muted: '#8A919C',
    accent: '#2E6CB8',
    accentPressed: '#255A9B',
    onAccent: '#FFFFFF',
    accentSoft: '#E8F0FB',
    success: '#2E8B57',
    danger: '#C8372D',
    star: '#E8A317',
  },
  dark: {
    // Core
    text: '#F3F5F7',
    background: '#0D0F12',
    backgroundElement: '#191C21',
    backgroundSelected: '#23272E',
    textSecondary: '#A2AAB5',

    // Extended palette
    card: '#15181D',
    border: '#272B32',
    muted: '#79818C',
    accent: '#5B9BE8',
    accentPressed: '#4C8AD6',
    onAccent: '#0B1016',
    accentSoft: '#172536',
    success: '#4CB07A',
    danger: '#F2655A',
    star: '#F0B543',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;
/** Structural palette type both light and dark satisfy (values widened to string). */
export type ThemePalette = { readonly [K in ThemeColor]: string };

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
}) as { sans: string; serif: string; rounded: string; mono: string };

/** 4pt spacing scale. */
export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

/** Corner radii. Always pair with `borderCurve: 'continuous'`. */
export const Radii = {
  sm: 8,
  md: 12,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

export const MaxContentWidth = 640;

/** A neutral blurhash used as a placeholder while remote food images load. */
export const FOOD_BLURHASH = 'L6Pj0^jE.AyE_3t7t7R**0o#DgR4';
