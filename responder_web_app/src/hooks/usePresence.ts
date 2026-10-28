import { useEffect, useRef, useState } from 'react'
import { updatePresence } from '@/services'
import type { Coordinates } from '@/types'

const HEARTBEAT_MS = 15_000
/** Smallest move worth reporting between heartbeats (~50 m). */
const MIN_MOVE_DEGREES = 0.0005

/**
 * Tells the command center (via responder_service) whether this responder is on duty and where they are:
 * immediately on change, on meaningful movement, and every 15 s while on duty.
 */
export function usePresence(onDuty: boolean | null, location: Coordinates | null) {
  const [error, setError] = useState<string | null>(null)
  const lastSent = useRef<Coordinates | null>(null)
  const latest = useRef(location)
  latest.current = location

  const moved =
    location != null &&
    (lastSent.current == null ||
      Math.abs(location.latitude - lastSent.current.latitude) > MIN_MOVE_DEGREES ||
      Math.abs(location.longitude - lastSent.current.longitude) > MIN_MOVE_DEGREES)
  const moveKey = onDuty && moved ? `${location?.latitude},${location?.longitude}` : 'steady'

  useEffect(() => {
    if (onDuty === null) return
    const send = () => {
      lastSent.current = latest.current
      updatePresence(onDuty, latest.current)
        .then(() => setError(null))
        .catch((e: Error) => setError(e.message))
    }
    send()
    if (!onDuty) return
    const timer = setInterval(send, HEARTBEAT_MS)
    return () => clearInterval(timer)
  }, [onDuty, moveKey])

  return error
}
