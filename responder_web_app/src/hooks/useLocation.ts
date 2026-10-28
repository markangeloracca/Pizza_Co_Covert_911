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

/** The device's live GPS position, or a demo location. */
export function useLocation(source: string) {
  const [gps, setGps] = useState<Coordinates | null>(null)
  const [error, setError] = useState<string | null>(null)
  const useGps = source === 'gps'

  useEffect(() => {
    if (!useGps) return
    if (!navigator.geolocation) {
      setError('GPS is not available on this device')
      return
    }
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        setGps({ latitude: position.coords.latitude, longitude: position.coords.longitude })
        setError(null)
      },
      (e) => setError(e.code === e.PERMISSION_DENIED ? 'Location permission denied' : 'Waiting for GPS fix…'),
      { enableHighAccuracy: true, maximumAge: 5_000 },
    )
    return () => navigator.geolocation.clearWatch(watchId)
  }, [useGps])

  const location = useMemo(() => {
    if (useGps) return gps
    const preset = DEMO_LOCATIONS[source]
    return preset ? { latitude: preset.latitude, longitude: preset.longitude } : null
  }, [useGps, gps, source])

  return { location, error: useGps ? error : null }
}
