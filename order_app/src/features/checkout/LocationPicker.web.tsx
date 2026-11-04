/**
 * Delivery location picker — web fallback.
 *
 * `expo-maps` is native-only, so on web (the Expo Web target used for demos)
 * we keep the same contract but capture the coordinate from the browser's
 * geolocation (via expo-location) instead of a draggable map. Reverse
 * geocoding is unavailable on web, so the address stays driven by the typed
 * field in checkout; we report the precise coordinate only.
 */

import * as Location from 'expo-location';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { Icon } from '@/components/ui';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { PickedLocation } from './LocationPicker';

export type { PickedLocation } from './LocationPicker';

interface LocationPickerProps {
  onChange: (loc: PickedLocation) => void;
  initialRegion?: { latitude: number; longitude: number };
  /** Accepted for parity with native; there is no map to recentre on web. */
  focusPoint?: { latitude: number; longitude: number } | null;
}

export function LocationPicker({ onChange }: LocationPickerProps) {
  const theme = useTheme();
  const [locating, setLocating] = useState(false);
  const [captured, setCaptured] = useState(false);
  const [denied, setDenied] = useState(false);

  const useMyLocation = useCallback(async () => {
    setLocating(true);
    setDenied(false);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setDenied(true);
        return;
      }
      const fix = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      const { latitude, longitude, accuracy } = fix.coords;
      setCaptured(true);
      onChange({ latitude, longitude, accuracy: accuracy ?? 30, address: '' });
    } catch {
      setDenied(true);
    } finally {
      setLocating(false);
    }
  }, [onChange]);

  return (
    <Pressable
      onPress={useMyLocation}
      disabled={locating}
      accessibilityRole="button"
      style={[styles.row, { backgroundColor: theme.accentSoft, borderColor: theme.accent }]}
    >
      {locating ? (
        <ActivityIndicator size="small" color={theme.accent} />
      ) : (
        <Icon name={captured ? 'checkmark.circle.fill' : 'location.fill'} size={18} color="accent" />
      )}
      <Text style={[styles.text, { color: theme.accent }]}>
        {captured
          ? 'Current location attached'
          : denied
            ? 'Location off — we’ll use your address'
            : 'Use my current location'}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radii.md,
    borderCurve: 'continuous',
    borderWidth: 1.5,
  },
  text: { flex: 1, fontSize: 15, fontWeight: '700' },
});
