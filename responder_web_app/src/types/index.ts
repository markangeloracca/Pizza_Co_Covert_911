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

export type DispatchStatus = Exclude<LifecycleStatus, 'TRIAGED'> | 'DECLINED' | 'REASSIGNED' | 'WITHDRAWN'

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

/** One entry in a responder's activity log: a duty change or a dispatch lifecycle event. */
export interface ArchiveLogEntry {
  logId: string
  responderId: string
  incidentId: string | null
  eventType: string
  status: string | null
  reason: string | null
  lat: number | null
  lng: number | null
  occurredAt: string
}

/** A resolved incident's investigation-archive summary (GET /api/v1/responders/archive). */
export interface ArchivedIncidentSummary {
  incidentId: string
  responderId: string
  orderId: string | null
  priorityLevel: string | null
  incidentCategory: string | null
  suspectStatus: string | null
  subject: { name?: string | null; phone?: string | null; homeAddress?: string | null } | null
  dispatchedAt: string | null
  resolvedAt: string
  archivedAt: string
  logEntryCount: number
}

export interface ArchivedIncidentDetail {
  summary: ArchivedIncidentSummary
  entries: ArchiveLogEntry[]
}

/** One responder shift's action report (GET /api/v1/responders/archive/shifts): login to logout. */
export interface ArchivedShiftSummary {
  shiftId: string
  responderId: string
  responderName: string | null
  responderCallsign: string | null
  loginAt: string
  logoutAt: string
  archivedAt: string
  logEntryCount: number
}

export interface ArchivedShiftDetail {
  summary: ArchivedShiftSummary
  entries: ArchiveLogEntry[]
}
