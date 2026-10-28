import { useEffect, useMemo, useState } from 'react'
import type { Coordinates } from '@/types'

/** Fixed positions around Calgary for demos and testing on a desktop without GPS. */
export const DEMO_LOCATIONS: Record<string, Coordinates & { label: string }> = {
  downtown: { label: 'Downtown', latitude: 51.0447, longitude: -114.0719 },
  university: { label: 'University District', latitude: 51.08, longitude: -114.14 },
  chinook: { label: 'Chinook Centre', latitude: 50.998, longitude: -114.073 },
  airport: { label: 'Airport (YYC)', latitude: 51.1215, longitude: -114.0076 },
  bowness: { label: 'Bowness', latitude: 51.089, longitude: -114.22 },
}

/** Give up waiting for a fix after this long and say why (the watch keeps trying in the background). */
const GPS_TIMEOUT_MS = 15_000

const NO_FIX_MESSAGE =
  'No GPS fix yet — this computer may not have GPS. Still trying; you can pick your location on the map meanwhile.'

function gpsErrorMessage(error: GeolocationPositionError) {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return 'Location is blocked for this site — allow it in the browser’s site settings, or pick your location on the map.'
    case error.POSITION_UNAVAILABLE:
      return 'This device couldn’t determine its location — pick your location on the map instead.'
    default:
      return NO_FIX_MESSAGE
  }
}

/**
 * The responder's position: live device GPS, a location picked on the map, or a demo location.
 * GPS problems are reported instead of waiting forever.
 */
export function useLocation(source: string, picked: Coordinates | null) {
  const [gps, setGps] = useState<Coordinates | null>(null)
  const [error, setError] = useState<string | null>(null)
  const useGps = source === 'gps'

  useEffect(() => {
    if (!useGps) return
    if (!navigator.geolocation) {
      setError('This browser has no location support — pick your location on the map instead.')
      return
    }
    setError(null)
    let gotFix = false
    // Some browsers never call back at all (e.g. no location service on a desktop), so keep our own deadline
    const deadline = setTimeout(() => {
      if (!gotFix) setError(NO_FIX_MESSAGE)
    }, GPS_TIMEOUT_MS)
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        gotFix = true
        setGps({ latitude: position.coords.latitude, longitude: position.coords.longitude })
        setError(null)
      },
      (e) => setError(gpsErrorMessage(e)),
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: GPS_TIMEOUT_MS },
    )
    return () => {
      clearTimeout(deadline)
      navigator.geolocation.clearWatch(watchId)
    }
  }, [useGps])

  const location = useMemo(() => {
    if (useGps) return gps
    if (source === 'map') return picked
    const preset = DEMO_LOCATIONS[source]
    return preset ? { latitude: preset.latitude, longitude: preset.longitude } : null
  }, [useGps, gps, source, picked])

  return { location, error: useGps ? error : null }
}
