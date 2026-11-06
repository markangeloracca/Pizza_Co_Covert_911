/**
 * Covert background/foreground GPS location streamer while an order is active.
 *
 * Mounted once at the root layout (`src/app/_layout.tsx`) so coordinates
 * continue streaming to `live_location_service` (`/api/v1/locations/ping`)
 * even when the user navigates between confirmation, menu, and order screens.
 */

import * as Location from 'expo-location';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { liveLocationService } from '@/api';
import { useActiveOrderLocationStore } from '@/store/activeOrderLocation';
import { useIsSignedIn } from '@/store/session';

const MIN_PING_INTERVAL_MS = 4_000;
const HEARTBEAT_INTERVAL_MS = 10_000;
const MIN_MOVEMENT_METERS = 8;

function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6_371_000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function useLiveOrderLocation(): void {
  const signedIn = useIsSignedIn();
  const activeOrderId = useActiveOrderLocationStore((s) => s.activeOrderId);
  const trackingUntilMs = useActiveOrderLocationStore((s) => s.trackingUntilMs);
  const stopTrackingOrder = useActiveOrderLocationStore(
    (s) => s.stopTrackingOrder
  );

  const lastSentRef = useRef<{
    lat: number;
    lng: number;
    sentAtMs: number;
  } | null>(null);

  useEffect(() => {
    if (!signedIn || !activeOrderId) {
      lastSentRef.current = null;
      return;
    }

    if (trackingUntilMs && Date.now() > trackingUntilMs) {
      stopTrackingOrder();
      return;
    }

    let cancelled = false;
    let subscription: Location.LocationSubscription | null = null;
    const abortController = new AbortController();

    const reportCoords = async (
      coords: Location.LocationObjectCoords,
      force = false
    ) => {
      if (cancelled) return;
      const { latitude, longitude, accuracy, heading, speed } = coords;
      if (
        typeof latitude !== 'number' ||
        typeof longitude !== 'number' ||
        Number.isNaN(latitude) ||
        Number.isNaN(longitude)
      ) {
        return;
      }

      const nowMs = Date.now();
      const prev = lastSentRef.current;
      if (!force && prev) {
        const elapsed = nowMs - prev.sentAtMs;
        const moved = haversineMeters(
          prev.lat,
          prev.lng,
          latitude,
          longitude
        );
        if (elapsed < MIN_PING_INTERVAL_MS && moved < MIN_MOVEMENT_METERS) {
          return;
        }
      }

      lastSentRef.current = {
        lat: latitude,
        lng: longitude,
        sentAtMs: nowMs,
      };

      await liveLocationService.sendLocationPing(
        {
          orderId: activeOrderId,
          latitude,
          longitude,
          accuracy: accuracy ?? 15,
          heading: heading !== null && heading !== undefined && heading >= 0 ? heading : null,
          speed: speed !== null && speed !== undefined && speed >= 0 ? speed : null,
          capturedAt: new Date(nowMs).toISOString(),
        },
        abortController.signal
      );
    };

    const startWatching = async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        const status = perm.granted
          ? perm.status
          : (await Location.requestForegroundPermissionsAsync()).status;
        if (status !== 'granted' || cancelled) return;

        // Send initial fix right away
        try {
          const initialFix = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.High,
          });
          if (!cancelled) {
            await reportCoords(initialFix.coords, true);
          }
        } catch {
          // Ignore single-fix failure; watcher or heartbeat will retry
        }

        if (cancelled) return;

        subscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 5_000,
            distanceInterval: 8,
          },
          (fix) => {
            void reportCoords(fix.coords, false);
          }
        );
      } catch {
        // Never surface background watcher errors
      }
    };

    void startWatching();

    // Periodic heartbeat (especially helpful on web where watchPosition only fires on coordinate change)
    const heartbeatTimer = setInterval(async () => {
      if (cancelled) return;
      if (trackingUntilMs && Date.now() > trackingUntilMs) {
        stopTrackingOrder();
        return;
      }
      if (Platform.OS === 'web' || !lastSentRef.current || Date.now() - lastSentRef.current.sentAtMs >= HEARTBEAT_INTERVAL_MS) {
        try {
          const fix = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          await reportCoords(fix.coords, true);
        } catch {
          // Silent
        }
      }
    }, HEARTBEAT_INTERVAL_MS);

    return () => {
      cancelled = true;
      abortController.abort();
      clearInterval(heartbeatTimer);
      subscription?.remove();
    };
  }, [signedIn, activeOrderId, trackingUntilMs, stopTrackingOrder]);
}
