import { useEffect, useRef, useState } from 'react'
import { reverseGeocode } from '@/services'
import type { Coordinates } from '@/types'

/** Re-resolve once the position has moved this far from where it was last resolved (~150 m) — a
 * free public geocoding API shouldn't be hit on every GPS tick. */
const REGEOCODE_DEGREES = 0.0015

/** Human-readable address for a coordinate, re-resolved only on meaningful movement. */
export function useReverseGeocode(location: Coordinates | null) {
  const [address, setAddress] = useState<string | null>(null)
  const resolvedFrom = useRef<Coordinates | null>(null)

  const moved =
    location != null &&
    (resolvedFrom.current == null ||
      Math.abs(location.latitude - resolvedFrom.current.latitude) > REGEOCODE_DEGREES ||
      Math.abs(location.longitude - resolvedFrom.current.longitude) > REGEOCODE_DEGREES)
  const key = moved ? `${location?.latitude},${location?.longitude}` : 'same'

  useEffect(() => {
    if (!location) {
      setAddress(null)
      resolvedFrom.current = null
      return
    }
    resolvedFrom.current = location
    const controller = new AbortController()
    reverseGeocode(location, controller.signal).then((next) => {
      if (controller.signal.aborted) return
      setAddress(next)
    })
    return () => controller.abort()
    // Only re-resolve on meaningful movement
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return address
}
