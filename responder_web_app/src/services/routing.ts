// Driving route from the responder to the incident (OSRM). Falls back to a straight line if unavailable.
import type { Coordinates } from '@/types'

const ROUTING_URL = import.meta.env.VITE_ROUTING_URL || 'https://router.project-osrm.org'
const TIMEOUT_MS = 6_000

export interface Route {
  /** [lng, lat] pairs along the road */
  coordinates: [number, number][]
  distanceMeters: number
  durationSeconds: number
}

export async function fetchDrivingRoute(from: Coordinates, to: Coordinates, signal?: AbortSignal): Promise<Route | null> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  const url = `${ROUTING_URL}/route/v1/driving/${from.longitude},${from.latitude};${to.longitude},${to.latitude}?overview=full&geometries=geojson`
  try {
    const response = await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
    if (!response.ok) return null
    const body = (await response.json()) as {
      code: string
      routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[]
    }
    const route = body.code === 'Ok' ? body.routes?.[0] : undefined
    return route
      ? { coordinates: route.geometry.coordinates, distanceMeters: route.distance, durationSeconds: route.duration }
      : null
  } catch {
    return null
  }
}
