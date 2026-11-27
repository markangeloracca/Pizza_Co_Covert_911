/** Address field with a suggestion dropdown. Knows no provider. */

import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { TextField } from '@/components/ui';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import type {
  AddressSearchArea,
  AddressSearchProvider,
  AddressSuggestion,
  ResolvedAddress,
} from './AddressSearchProvider';
import { DELIVERY_AREA, addressSearchProvider } from './provider';
import { useAddressSuggestions } from './useAddressSuggestions';

interface AddressSearchFieldProps {
  label: string;
  value: string;
  placeholder?: string;
  onChangeText: (text: string) => void;
  onSelect: (address: ResolvedAddress) => void;
  /** Told whenever the customer starts or stops typing an address here. */
  onSearchingChange?: (searching: boolean) => void;
  provider?: AddressSearchProvider;
  area?: AddressSearchArea;
  /** Stable automation handle for the input (E2E tests). */
  testID?: string;
}

export function AddressSearchField({
  label,
  value,
  placeholder,
  onChangeText,
  onSelect,
  onSearchingChange,
  provider = addressSearchProvider,
  area = DELIVERY_AREA,
  testID,
}: AddressSearchFieldProps) {
  const theme = useTheme();
  // The last text the customer typed here. The list is open only while `value`
  // still equals it, which closes it both when a suggestion is picked and when
  // the parent writes the field itself (the map does when the pin is dragged)
  // — neither is someone searching.
  const [typed, setTyped] = useState<string | null>(null);

  const open = typed !== null && value === typed;
  const { suggestions, searching } = useAddressSuggestions(value, open, provider, area);

  // `open` also answers "is the customer typing right now", which the parent
  // needs so nothing else writes the field underneath them.
  useEffect(() => {
    onSearchingChange?.(open);
  }, [open, onSearchingChange]);

  const handleChangeText = useCallback(
    (text: string) => {
      setTyped(text);
      onChangeText(text);
    },
    [onChangeText]
  );

  const handleSelect = useCallback(
    async (suggestion: AddressSuggestion) => {
      const address = await provider.resolve(suggestion);
      if (!address) return;
      setTyped(null);
      onChangeText(address.formattedAddress);
      onSelect(address);
    },
    [provider, onChangeText, onSelect]
  );

  return (
    <View style={styles.wrap}>
      <TextField
        label={label}
        value={value}
        onChangeText={handleChangeText}
        placeholder={placeholder}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="search"
        testID={testID}
      />

      {open && suggestions.length > 0 ? (
        <View
          style={[styles.list, { backgroundColor: theme.card, borderColor: theme.border }]}
        >
          {suggestions.map((suggestion, index) => (
            <SuggestionRow
              key={suggestion.id}
              suggestion={suggestion}
              first={index === 0}
              onPress={handleSelect}
            />
          ))}
        </View>
      ) : null}

      {searching ? (
        <View style={styles.searching}>
          <ActivityIndicator size="small" color={theme.muted} />
        </View>
      ) : null}
    </View>
  );
}

function SuggestionRow({
  suggestion,
  first,
  onPress,
}: {
  suggestion: AddressSuggestion;
  first: boolean;
  onPress: (suggestion: AddressSuggestion) => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => onPress(suggestion)}
      style={({ pressed }) => [
        styles.row,
        !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
        pressed && { backgroundColor: theme.backgroundSelected },
      ]}
    >
      <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
        {suggestion.title}
      </Text>
      {suggestion.subtitle ? (
        <Text style={[styles.subtitle, { color: theme.textSecondary }]} numberOfLines={1}>
          {suggestion.subtitle}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.one },
  list: {
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: Radii.md,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  row: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, gap: 2 },
  title: { fontSize: 15, fontWeight: '600' },
  subtitle: { fontSize: 13, fontWeight: '500' },
  searching: { alignItems: 'flex-start', paddingLeft: Spacing.one },
});
