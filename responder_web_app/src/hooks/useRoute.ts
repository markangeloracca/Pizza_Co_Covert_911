import { useEffect, useRef, useState } from 'react'
import { fetchDrivingRoute, type Route } from '@/services'
import type { Coordinates } from '@/types'

/** Re-route once the responder has moved this far from where the current route starts (~150 m). */
const REROUTE_DEGREES = 0.0015

export type RouteState = 'idle' | 'loading' | 'ready' | 'unavailable'

/** Driving route from the responder to the incident, refreshed as the responder moves. */
export function useRoute(from: Coordinates | null, to: Coordinates | null) {
  const [route, setRoute] = useState<Route | null>(null)
  const [state, setState] = useState<RouteState>('idle')
  const routedFrom = useRef<Coordinates | null>(null)

  const moved =
    from != null &&
    (routedFrom.current == null ||
      Math.abs(from.latitude - routedFrom.current.latitude) > REROUTE_DEGREES ||
      Math.abs(from.longitude - routedFrom.current.longitude) > REROUTE_DEGREES)
  const fromKey = moved ? `${from.latitude},${from.longitude}` : 'same'
  const toKey = to ? `${to.latitude},${to.longitude}` : 'none'

  useEffect(() => {
    if (!from || !to) {
      setState('idle')
      return
    }
    routedFrom.current = from
    const controller = new AbortController()
    setState((previous) => (previous === 'ready' ? previous : 'loading'))
    fetchDrivingRoute(from, to, controller.signal).then((next) => {
      if (controller.signal.aborted) return
      setRoute(next)
      setState(next ? 'ready' : 'unavailable')
    })
    return () => controller.abort()
    // Only re-route on meaningful movement or a new destination
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromKey, toKey])

  return { route, state }
}
