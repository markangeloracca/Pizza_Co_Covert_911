// Shared TypeScript interfaces and domain types

/** Signed-in responder, from their Keycloak token. */
export interface ResponderSession {
  accessToken: string
  refreshToken: string
  accessTokenExpiresAt: number
  refreshTokenExpiresAt: number
  responderId: string
  username: string
  name: string
  callsign: string
  specialization: string | null
}

/** Full lifecycle as shown to the responder. TRIAGED/DISPATCHED are set by the command center. */
export type LifecycleStatus = 'TRIAGED' | 'DISPATCHED' | 'ACCEPTED' | 'EN_ROUTE' | 'ON_SCENE' | 'RESOLVED'

export type DispatchStatus = Exclude<LifecycleStatus, 'TRIAGED'> | 'DECLINED' | 'REASSIGNED'

/** Statuses a responder can report. */
export type ResponderAction = 'ACCEPTED' | 'DECLINED' | 'EN_ROUTE' | 'ON_SCENE' | 'RESOLVED'

export interface StatusChange {
  status: DispatchStatus
  at: string
}

export interface EmergencyContact {
  name: string | null
  phone: string | null
  relationship: string | null
}

export interface Dispatch {
  eventId: string
  occurredAt: string
  incidentId: string
  orderId: string | null
  responderId: string
  priorityLevel: string | null
  incidentCategory: string | null
  suspectStatus: string | null
  tacticalFlags: string[]
  location: { lat?: number | null; lng?: number | null; fullAddress?: string | null } | null
  subject: {
    victimId?: string | null
    name?: string | null
    phone?: string | null
    homeAddress?: string | null
    emergencyContact?: EmergencyContact | null
  } | null
  status: DispatchStatus
  statusHistory: StatusChange[]
  receivedAt: string
  updatedAt: string
}

export type StreamState = 'connecting' | 'live' | 'reconnecting'

export interface Coordinates {
  latitude: number
  longitude: number
}
