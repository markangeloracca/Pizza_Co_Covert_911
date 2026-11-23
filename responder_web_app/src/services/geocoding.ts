// Human-readable address for a coordinate, via Geoapify's reverse-geocoding API (free tier, key
// restricted by origin in the Geoapify project dashboard since this call runs client-side).
import type { Coordinates } from '@/types'

const GEOCODE_URL = import.meta.env.VITE_GEOCODE_URL || 'https://api.geoapify.com/v1/geocode/reverse'
const API_KEY = import.meta.env.VITE_GEOAPIFY_API_KEY
const TIMEOUT_MS = 6_000

export async function reverseGeocode(coords: Coordinates, signal?: AbortSignal): Promise<string | null> {
  if (!API_KEY) return null
  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  const url = `${GEOCODE_URL}?lat=${coords.latitude}&lon=${coords.longitude}&format=json&apiKey=${API_KEY}`
  try {
    const response = await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
    if (!response.ok) return null
    const body = (await response.json()) as { results?: { formatted?: string }[] }
    return body.results?.[0]?.formatted ?? null
  } catch {
    return null
  }
}
