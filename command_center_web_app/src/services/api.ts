import { getStoredOperatorSession, saveOperatorSession } from "@/services/auth"
import type {
  DispatchAssignment,
  Incident,
  ResponderUnit,
  SimulateIncidentRequest,
  TriageOverrideRequest,
} from "@/types"

const API_BASE = import.meta.env.VITE_API_BASE_URL || ""

/** The command center refused a request in its current state (HTTP 409), e.g. an unavailable unit. */
export class RequestRefusedError extends Error {}

function buildAuthHeaders(includeBearer = true): Record<string, string> {
  const session = getStoredOperatorSession()
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
  }
  if (includeBearer && session.accessToken) {
    headers["Authorization"] = `Bearer ${session.accessToken}`
  }
  return headers
}

async function fetchThroughGateway(
  path: string,
  init?: Omit<RequestInit, "headers">
): Promise<Response> {
  const session = getStoredOperatorSession()
  const url = `${API_BASE}${path}`
  const response = await fetch(url, {
    ...init,
    headers: buildAuthHeaders(true),
  })

  if (response.status === 401 && session.accessToken) {
    // Clear stale/rotated Keycloak token so API Gateway permitAll routes remain accessible
    saveOperatorSession({
      ...session,
      accessToken: null,
      mode: "local-ops",
    })
    return fetch(url, {
      ...init,
      headers: buildAuthHeaders(false),
    })
  }

  return response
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
      const res = await fetchThroughGateway("/api/v1/dispatch/incidents", { signal })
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
      const res = await fetchThroughGateway("/api/v1/dispatch/responders", { signal })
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
      const res = await fetchThroughGateway("/api/v1/dispatch/assignments", { signal })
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
      const res = await fetchThroughGateway(
        `/api/v1/dispatch/incidents/${encodeURIComponent(incidentId)}/assign`,
        {
          method: "POST",
          body: JSON.stringify({ responderId }),
        }
      )
      if (res.ok) {
        return (await res.json()) as Incident
      }
      if (res.status === 409) {
        const body = (await res.json().catch(() => null)) as { message?: string } | null
        throw new RequestRefusedError(body?.message ?? "That unit cannot be assigned right now.")
      }
    } catch (err) {
      if (err instanceof RequestRefusedError) throw err
      // Backend unreachable
    }
    return null
  },

  async triageOverride(incidentId: string, payload: TriageOverrideRequest): Promise<Incident | null> {
    try {
      const res = await fetchThroughGateway(
        `/api/v1/dispatch/incidents/${encodeURIComponent(incidentId)}/triage`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        }
      )
      if (res.ok) {
        return (await res.json()) as Incident
      }
    } catch {
      // Backend unreachable
    }
    return null
  },

  async simulateIncident(payload?: SimulateIncidentRequest): Promise<Incident | null> {
    try {
      const res = await fetchThroughGateway("/api/v1/dispatch/incidents/simulate", {
        method: "POST",
        body: JSON.stringify(payload ?? {}),
      })
      if (res.ok) {
        return (await res.json()) as Incident
      }
    } catch {
      // Backend unreachable
    }
    return null
  },

  async registerResponderPresence(payload: {
    responderId: string
    callsign: string
    status: "AVAILABLE" | "OFF_DUTY"
    lat: number
    lng: number
  }): Promise<ResponderUnit | null> {
    try {
      const res = await fetchThroughGateway("/api/v1/dispatch/responders/presence", {
        method: "POST",
        body: JSON.stringify({
          eventId: `pres-${Date.now()}`,
          eventType: "responders.LocationUpdated",
          timestamp: new Date().toISOString(),
          ...payload,
        }),
      })
      if (res.ok) {
        return (await res.json()) as ResponderUnit
      }
    } catch {
      // Backend unreachable
    }
    return null
  },
}
