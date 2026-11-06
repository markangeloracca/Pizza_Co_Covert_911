import { haversineDistanceKm } from "@/services/api"

const ROUTING_URL =
  import.meta.env.VITE_ROUTING_URL || "https://router.project-osrm.org"
const TIMEOUT_MS = 6_000

export interface DrivingRoute {
  /** [lng, lat] pairs along the road network from responder to incident */
  coordinates: [number, number][]
  distanceMeters: number
  durationSeconds: number
  /** True when OSRM is unreachable and a straight-line Haversine path is used */
  straight: boolean
}

/**
 * Fetches the shortest driving road route from a responder's coordinates to an incident's
 * coordinates via OSRM (same routing engine as responder_web_app), falling back to a
 * straight-line vector with Haversine distance/ETA if OSRM is unreachable.
 */
export async function fetchDrivingRoute(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
  signal?: AbortSignal
): Promise<DrivingRoute> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  const url = `${ROUTING_URL}/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`

  try {
    const response = await fetch(url, {
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
    if (response.ok) {
      const body = (await response.json()) as {
        code: string
        routes?: {
          distance: number
          duration: number
          geometry: { coordinates: [number, number][] }
        }[]
      }
      const route = body.code === "Ok" ? body.routes?.[0] : undefined
      if (route && route.geometry.coordinates.length >= 2) {
        return {
          coordinates: route.geometry.coordinates,
          distanceMeters: route.distance,
          durationSeconds: route.duration,
          straight: false,
        }
      }
    }
  } catch {
    // Fall through to Haversine straight-line fallback below
  }

  const distKm = haversineDistanceKm(fromLat, fromLng, toLat, toLng)
  const distanceMeters = Math.round(distKm * 1000)
  // Estimate city response speed ~45 km/h (12.5 m/s)
  const durationSeconds = Math.max(30, Math.round(distanceMeters / 12.5))

  return {
    coordinates: [
      [fromLng, fromLat],
      [toLng, toLat],
    ],
    distanceMeters,
    durationSeconds,
    straight: true,
  }
}

export function formatRouteDistance(distanceMeters: number): string {
  if (distanceMeters < 1000) {
    return `${Math.round(distanceMeters)} m`
  }
  return `${(distanceMeters / 1000).toFixed(1)} km`
}

export function formatRouteEta(durationSeconds: number): string {
  const mins = Math.max(1, Math.round(durationSeconds / 60))
  return `~${mins} min ETA`
}

export function formatRouteBadge(route: DrivingRoute | undefined): string | null {
  if (!route) return null
  return `${formatRouteDistance(route.distanceMeters)} · ${formatRouteEta(
    route.durationSeconds
  )}`
}
