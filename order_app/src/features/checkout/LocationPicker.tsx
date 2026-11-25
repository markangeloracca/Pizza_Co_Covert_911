/**
 * Delivery location picker (native: iOS Apple Maps / Android Google Maps).
 *
 * A fixed pin sits at the screen centre; dragging the map moves the delivery
 * point under it, and the chosen coordinate is reverse-geocoded into the
 * address line. "Use my location" snaps to a real GPS fix (with its true
 * accuracy). The parent receives { latitude, longitude, accuracy, address }.
 *
 * Why a centre overlay instead of a draggable marker: it is smooth, has no
 * native marker-drag jank, and reads as an ordinary "set your delivery spot"
 * control — in character for a food app (covertness). The precise
 * coordinate it captures is exactly what downstream map consumers need; the
 * picker itself attaches no meaning to it.
 */

import { AppleMaps, GoogleMaps } from 'expo-maps';
import * as Location from 'expo-location';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/ui';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** What the picker reports upward. */
export interface PickedLocation {
  latitude: number;
  longitude: number;
  /** Fix accuracy in metres (real from GPS; nominal when hand-placed). */
  accuracy: number;
  /** Reverse-geocoded single-line address (best effort). */
  address: string;
}

interface LocationPickerProps {
  /** Called whenever the chosen point settles. */
  onChange: (loc: PickedLocation) => void;
  /** Initial camera centre before a GPS fix (view only — never reported). */
  initialRegion?: { latitude: number; longitude: number };
  /**
   * External target to recentre the pin on (field → map). The parent sets a
   * fresh object whenever the typed address resolves to a coordinate; the
   * picker moves there and reports the settled point back via onChange.
   */
  focusPoint?: { latitude: number; longitude: number } | null;
}

/** Camera fallback only — Calgary city centre. NOT reported as a location. */
const DEFAULT_REGION = { latitude: 51.0447, longitude: -114.0719 };
const DEFAULT_ZOOM = 16;
/** Accuracy (m) attributed to a hand-placed pin that isn't a live GPS fix. */
const MANUAL_ACCURACY_M = 30;
const GEOCODE_DEBOUNCE_MS = 450;
/** How long a camera move the picker itself started keeps arriving for. */
const SELF_MOVE_SETTLE_MS = 1200;

type MapRef = { setCameraPosition: (c?: {
  coordinates?: { latitude?: number; longitude?: number };
  zoom?: number;
}) => Promise<void> };

/** Compose a short, human address from a reverse-geocode result. */
function formatAddress(a: Location.LocationGeocodedAddress | undefined): string {
  if (!a) return '';
  const line = [
    [a.streetNumber, a.street].filter(Boolean).join(' '),
    a.city,
    a.region,
  ]
    .filter(Boolean)
    .join(', ');
  return line || a.name || '';
}

/**
 * Recentre the camera, tolerating a native view that is not attached — it is
 * absent for a moment on mount and again once the screen is left, and the
 * rejection would otherwise surface as a raw error over the order.
 */
async function moveCamera(map: MapRef | null, latitude: number, longitude: number) {
  try {
    await map?.setCameraPosition({ coordinates: { latitude, longitude }, zoom: DEFAULT_ZOOM });
  } catch {
    // The pin still holds the point; only the view failed to follow.
  }
}

export function LocationPicker({ onChange, initialRegion, focusPoint }: LocationPickerProps) {
  const theme = useTheme();
  const mapRef = useRef<MapRef | null>(null);
  const start = initialRegion ?? DEFAULT_REGION;

  const [locating, setLocating] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [address, setAddress] = useState('');

  // The latest camera centre, and whether the current point is a live GPS fix.
  const centreRef = useRef(start);
  const accuracyRef = useRef(MANUAL_ACCURACY_M);
  const initializedRef = useRef(false);
  const geocodeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Until this moment, camera moves are the picker's own doing, not a pan.
  const selfMoveUntilRef = useRef(0);

  /** Reverse-geocode the current centre into the picker's own address line. */
  const resolveCentre = useCallback(async (): Promise<string> => {
    const { latitude, longitude } = centreRef.current;
    setResolving(true);
    let line = '';
    try {
      const [first] = await Location.reverseGeocodeAsync({ latitude, longitude });
      line = formatAddress(first);
    } catch {
      // Geocoding is best-effort; the coordinate is what matters.
    } finally {
      setResolving(false);
    }
    setAddress(line);
    return line;
  }, []);

  /** Resolve the centre and report it upward — only when the pin is the author. */
  const resolveAndEmit = useCallback(async () => {
    const line = await resolveCentre();
    const { latitude, longitude } = centreRef.current;
    onChange({ latitude, longitude, accuracy: accuracyRef.current, address: line });
  }, [resolveCentre, onChange]);

  const scheduleResolve = useCallback(() => {
    if (geocodeTimer.current) clearTimeout(geocodeTimer.current);
    geocodeTimer.current = setTimeout(resolveAndEmit, GEOCODE_DEBOUNCE_MS);
  }, [resolveAndEmit]);

  const handleCameraMove = useCallback(
    (e: { coordinates: { latitude?: number; longitude?: number } }) => {
      const { latitude, longitude } = e.coordinates;
      if (latitude == null || longitude == null) return;
      centreRef.current = { latitude, longitude };
      // The first callback is the initial viewport, not a user choice.
      if (!initializedRef.current) {
        initializedRef.current = true;
        return;
      }
      // Recentring the pin ourselves also moves the camera. Resolving that
      // would overwrite the address the customer just chose or is still typing.
      if (Date.now() < selfMoveUntilRef.current) return;
      // A manual pan is no longer a GPS-grade fix.
      accuracyRef.current = MANUAL_ACCURACY_M;
      scheduleResolve();
    },
    [scheduleResolve]
  );

  /** Snap to the device's current position (a real, accurate fix). */
  const useMyLocation = useCallback(async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      const fix = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      const { latitude, longitude, accuracy } = fix.coords;
      centreRef.current = { latitude, longitude };
      accuracyRef.current = accuracy ?? MANUAL_ACCURACY_M;
      initializedRef.current = true;
      selfMoveUntilRef.current = Date.now() + SELF_MOVE_SETTLE_MS;
      await moveCamera(mapRef.current, latitude, longitude);
      await resolveAndEmit();
    } catch {
      // Keep the current pin; the user can place it by hand.
    } finally {
      setLocating(false);
    }
  }, [resolveAndEmit]);

  // No fix is taken on mount: the address starts empty and stays that way until
  // the customer types one, drags the pin, or asks for their location.
  useEffect(() => {
    return () => {
      if (geocodeTimer.current) clearTimeout(geocodeTimer.current);
    };
  }, []);

  // Field → map: recentre the pin on a coordinate the parent resolved. Nothing
  // is reported back — the parent already holds the point and a better label.
  useEffect(() => {
    if (!focusPoint) return;
    (async () => {
      centreRef.current = { latitude: focusPoint.latitude, longitude: focusPoint.longitude };
      accuracyRef.current = MANUAL_ACCURACY_M;
      initializedRef.current = true;
      selfMoveUntilRef.current = Date.now() + SELF_MOVE_SETTLE_MS;
      await moveCamera(mapRef.current, focusPoint.latitude, focusPoint.longitude);
      await resolveCentre();
    })();
    // Re-run only when the parent pushes a new target (resolveCentre is stable).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusPoint]);

  // Only the opening view. Held steady so a re-render — the parent gets one per
  // keystroke — never looks like a fresh camera instruction to the native map.
  const cameraPosition = useMemo(
    () => ({ coordinates: start, zoom: DEFAULT_ZOOM }),
    [start]
  );

  return (
    <View style={[styles.wrap, { borderColor: theme.border }]}>
      <View style={styles.map}>
        {Platform.OS === 'ios' ? (
          <AppleMaps.View
            ref={mapRef as never}
            style={StyleSheet.absoluteFill}
            cameraPosition={cameraPosition}
            onCameraMove={handleCameraMove}
            properties={{ isMyLocationEnabled: true }}
            uiSettings={{ myLocationButtonEnabled: false, compassEnabled: false }}
          />
        ) : (
          <GoogleMaps.View
            ref={mapRef as never}
            style={StyleSheet.absoluteFill}
            cameraPosition={cameraPosition}
            onCameraMove={handleCameraMove}
            properties={{ isMyLocationEnabled: true }}
            uiSettings={{ myLocationButtonEnabled: false, compassEnabled: false }}
          />
        )}

        {/* Fixed centre pin — the map moves beneath it. */}
        <View pointerEvents="none" style={styles.pinLayer}>
          <Icon name="mappin" size={30} color="accent" />
          <View style={[styles.pinDot, { backgroundColor: theme.accent }]} />
        </View>

        {/* Locate button */}
        <Pressable
          onPress={useMyLocation}
          disabled={locating}
          accessibilityRole="button"
          accessibilityLabel="Use my current location"
          style={[styles.locateBtn, { backgroundColor: theme.background, borderColor: theme.border }]}
        >
          {locating ? (
            <ActivityIndicator size="small" color={theme.accent} />
          ) : (
            <Icon name="location.fill" size={18} color="accent" />
          )}
        </Pressable>
      </View>

      <View style={[styles.addressBar, { borderTopColor: theme.border }]}>
        <Icon name="mappin.and.ellipse" size={16} color="accent" />
        <Text numberOfLines={1} style={[styles.addressText, { color: theme.text }]}>
          {resolving ? 'Finding address…' : address || 'Drag the map to set your spot'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: Radii.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  map: { height: 220, width: '100%' },
  pinLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    // Lift the pin so its tip (not its centre) marks the point.
    paddingBottom: 30,
  },
  pinDot: {
    width: 6,
    height: 6,
    borderRadius: Radii.pill,
    marginTop: -2,
    opacity: 0.5,
  },
  locateBtn: {
    position: 'absolute',
    right: Spacing.three,
    bottom: Spacing.three,
    width: 42,
    height: 42,
    borderRadius: Radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addressBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  addressText: { flex: 1, fontSize: 14, fontWeight: '600' },
});
