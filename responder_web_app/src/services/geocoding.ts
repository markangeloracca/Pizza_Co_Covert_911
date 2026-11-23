// Human-readable address for a coordinate (Nominatim/OpenStreetMap's free public reverse-geocoding
// API — same tier of free public service already used for driving routes in routing.ts).
import type { Coordinates } from '@/types'

const GEOCODE_URL = import.meta.env.VITE_GEOCODE_URL || 'https://nominatim.openstreetmap.org'
const TIMEOUT_MS = 6_000

export async function reverseGeocode(coords: Coordinates, signal?: AbortSignal): Promise<string | null> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  const url = `${GEOCODE_URL}/reverse?lat=${coords.latitude}&lon=${coords.longitude}&format=jsonv2&zoom=18`
  try {
    const response = await fetch(url, {
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return null
    const body = (await response.json()) as { display_name?: string }
    return body.display_name ?? null
  } catch {
    return null
  }
}
