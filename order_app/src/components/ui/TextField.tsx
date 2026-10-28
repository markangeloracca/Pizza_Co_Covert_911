import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface TextFieldProps extends TextInputProps {
  label: string;
}

/** Labeled text input used in sign-in and checkout. */
export function TextField({ label, style, ...rest }: TextFieldProps) {
  const theme = useTheme();
  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: theme.textSecondary }]}>{label}</Text>
      <TextInput
        placeholderTextColor={theme.muted}
        style={[
          styles.input,
          {
            color: theme.text,
            backgroundColor: theme.card,
            borderColor: theme.border,
          },
          style,
        ]}
        {...rest}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.one },
  label: { fontSize: 13, fontWeight: '700' },
  input: {
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: Radii.md,
    borderCurve: 'continuous',
    paddingHorizontal: Spacing.three,
    paddingVertical: 14,
    fontSize: 16,
  },
});
