/**
 * Button — compound component (Button + Button.Text + Button.Icon).
 *
 * Follows react-native-skills:
 *  - compound components over polymorphic string children
 *  - Pressable, not Touchable
 *  - borderCurve: 'continuous', boxShadow string, gap-based spacing
 */

import { createContext, useContext } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { Radii, Spacing, type ThemePalette } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';
export type ButtonSize = 'sm' | 'md';

interface ButtonContextValue {
  variant: ButtonVariant;
  disabled: boolean;
  theme: ThemePalette;
}

const ButtonContext = createContext<ButtonContextValue | null>(null);

function useButtonContext(): ButtonContextValue {
  const ctx = useContext(ButtonContext);
  if (!ctx) throw new Error('Button.* must be used inside <Button>');
  return ctx;
}

export interface ButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled = false,
  style,
  children,
  ...rest
}: ButtonProps) {
  const theme = useTheme();
  const isDisabled = disabled || loading;

  const surface = (pressed: boolean): ViewStyle => {
    if (variant === 'primary') {
      return { backgroundColor: pressed ? theme.accentPressed : theme.accent };
    }
    if (variant === 'secondary') {
      return {
        backgroundColor: pressed ? theme.backgroundSelected : theme.card,
        borderWidth: StyleSheet.hairlineWidth * 2,
        borderColor: theme.border,
      };
    }
    return { backgroundColor: pressed ? theme.backgroundElement : 'transparent' };
  };

  return (
    <ButtonContext.Provider value={{ variant, disabled: isDisabled, theme }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: isDisabled, busy: loading }}
        disabled={isDisabled}
        style={({ pressed }) => [
          styles.base,
          size === 'sm' ? styles.sm : styles.md,
          surface(pressed),
          fullWidth ? styles.fullWidth : null,
          isDisabled ? styles.disabled : null,
          style,
        ]}
        {...rest}
      >
        {loading ? (
          <ActivityIndicator
            color={variant === 'primary' ? theme.onAccent : theme.accent}
          />
        ) : (
          <View style={styles.content}>{children}</View>
        )}
      </Pressable>
    </ButtonContext.Provider>
  );
}

function ButtonText({ children }: { children: string }) {
  const { variant, theme } = useButtonContext();
  const color =
    variant === 'primary'
      ? theme.onAccent
      : variant === 'secondary'
        ? theme.text
        : theme.accent;
  return <Text style={[styles.label, { color }]}>{children}</Text>;
}

function ButtonIcon({ children }: { children: React.ReactNode }) {
  return <View style={styles.icon}>{children}</View>;
}

Button.Text = ButtonText;
Button.Icon = ButtonIcon;

const styles = StyleSheet.create({
  base: {
    borderRadius: Radii.lg,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  md: { paddingVertical: 14, paddingHorizontal: Spacing.four },
  sm: { paddingVertical: Spacing.two, paddingHorizontal: Spacing.three },
  fullWidth: { alignSelf: 'stretch' },
  disabled: { opacity: 0.5 },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  label: { fontSize: 16, fontWeight: '700' },
  icon: { alignItems: 'center', justifyContent: 'center' },
});
