import { getStoredOperatorSession } from "@/services/auth"
import type {
  DispatchAssignment,
  Incident,
  ResponderUnit,
  TriageOverrideRequest,
} from "@/types"

const API_BASE = import.meta.env.VITE_API_BASE_URL || ""

function buildAuthHeaders(): HeadersInit {
  const session = getStoredOperatorSession()
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
  }
  if (session.accessToken) {
    headers["Authorization"] = `Bearer ${session.accessToken}`
  }
  return headers
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const earthRadiusKm = 6371.0
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const sinLat = Math.sin(dLat / 2)
  const sinLng = Math.sin(dLng / 2)
  const h =
    sinLat * sinLat +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      sinLng *
      sinLng
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)))
  return earthRadiusKm * c
}

export const dispatchApi = {
  async getIncidents(signal?: AbortSignal): Promise<{ data: Incident[]; liveBackend: boolean }> {
    try {
      const res = await fetch(`${API_BASE}/api/v1/dispatch/incidents`, {
        headers: buildAuthHeaders(),
        signal,
      })
      if (res.ok) {
        const data = (await res.json()) as Incident[]
        return { data, liveBackend: true }
      }
    } catch {
      // Backend unreachable or request aborted
    }
    return { data: [], liveBackend: false }
  },

  async getResponders(signal?: AbortSignal): Promise<{ data: ResponderUnit[]; liveBackend: boolean }> {
    try {
      const res = await fetch(`${API_BASE}/api/v1/dispatch/responders`, {
        headers: buildAuthHeaders(),
        signal,
      })
      if (res.ok) {
        const data = (await res.json()) as ResponderUnit[]
        return { data, liveBackend: true }
      }
    } catch {
      // Backend unreachable or request aborted
    }
    return { data: [], liveBackend: false }
  },

  async getAssignments(signal?: AbortSignal): Promise<{ data: DispatchAssignment[]; liveBackend: boolean }> {
    try {
      const res = await fetch(`${API_BASE}/api/v1/dispatch/assignments`, {
        headers: buildAuthHeaders(),
        signal,
      })
      if (res.ok) {
        const data = (await res.json()) as DispatchAssignment[]
        return { data, liveBackend: true }
      }
    } catch {
      // Backend unreachable or request aborted
    }
    return { data: [], liveBackend: false }
  },

  async manualAssignResponder(incidentId: string, responderId: string): Promise<Incident | null> {
    try {
      const res = await fetch(`${API_BASE}/api/v1/dispatch/incidents/${encodeURIComponent(incidentId)}/assign`, {
        method: "POST",
        headers: buildAuthHeaders(),
        body: JSON.stringify({ responderId }),
      })
      if (res.ok) {
        return (await res.json()) as Incident
      }
    } catch {
      // Backend unreachable
    }
    return null
  },

  async triageOverride(incidentId: string, payload: TriageOverrideRequest): Promise<Incident | null> {
    try {
      const res = await fetch(`${API_BASE}/api/v1/dispatch/incidents/${encodeURIComponent(incidentId)}/triage`, {
        method: "PATCH",
        headers: buildAuthHeaders(),
        body: JSON.stringify(payload),
      })
      if (res.ok) {
        return (await res.json()) as Incident
      }
    } catch {
      // Backend unreachable
    }
    return null
  },
}
