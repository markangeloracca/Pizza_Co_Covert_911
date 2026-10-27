import { getStoredOperatorSession } from "@/services/auth"
import type {
  DispatchAssignment,
  Incident,
  ResponderUnit,
  TriageOverrideRequest,
} from "@/types"

const API_BASE = import.meta.env.VITE_API_BASE_URL || ""

/**
 * Calgary tactical seed fixtures used when previewing in standalone/demo mode
 * or before Kafka events have been published into command_center_service.
 */
export const CALGARY_SEED_RESPONDERS: ResponderUnit[] = [
  {
    responderId: "responder1",
    callsign: "UNIT-101",
    state: "BUSY",
    lat: 51.052,
    lng: -114.083,
    assignedIncidentId: "inc-calgary-101",
    updatedAt: "2026-10-27T01:40:00Z",
  },
  {
    responderId: "responder2",
    callsign: "EMS-202",
    state: "AVAILABLE",
    lat: 51.0412,
    lng: -114.0705,
    assignedIncidentId: null,
    updatedAt: "2026-10-27T01:41:00Z",
  },
  {
    responderId: "responder3",
    callsign: "UNIT-103",
    state: "RESERVED",
    lat: 51.0695,
    lng: -114.058,
    assignedIncidentId: "inc-calgary-102",
    updatedAt: "2026-10-27T01:41:30Z",
  },
  {
    responderId: "responder4",
    callsign: "UNIT-104",
    state: "AVAILABLE",
    lat: 51.0155,
    lng: -114.112,
    assignedIncidentId: null,
    updatedAt: "2026-10-27T01:39:00Z",
  },
  {
    responderId: "responder5",
    callsign: "EMS-205",
    state: "OFF_DUTY",
    lat: 51.0884,
    lng: -114.131,
    assignedIncidentId: null,
    updatedAt: "2026-10-27T01:15:00Z",
  },
]

export const CALGARY_SEED_INCIDENTS: Incident[] = [
  {
    incidentId: "inc-calgary-101",
    sourceOrderId: "ord-2222-0001",
    victimId: "customer1",
    victimName: "Alice Mercer",
    victimPhone: "+14035550101",
    homeAddress: "101 Maple Ave NW, Calgary, AB",
    emergencyContact: {
      name: "Evelyn Mercer",
      phone: "+14035550191",
      relationship: "Sister",
    },
    incidentCategory: "VIOLENT_ASSAULT",
    priorityLevel: "PRIORITY_1_CRITICAL_IMMEDIATE",
    suspectStatus: "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER",
    tacticalFlags: [
      "COERCION_DURESS_ALERT",
      "SILENT_APPROACH_NO_SIRENS",
      "INDICATOR_BLEEDING",
      "CHILDREN_PRESENT_IN_RESIDENCE",
    ],
    unrecognized: [],
    coordinates: {
      lat: 51.05342,
      lng: -114.08419,
      accuracyMeters: 4.5,
      capturedAt: "2026-10-27T01:38:00Z",
    },
    fullAddress: "101 Maple Ave NW, Calgary, AB, Apt 304 (Buzz 304, back door unlocked)",
    covertNotesHistory: [
      "Leave at door, please do not knock loudly.",
      "Victim submitted Cancel Code 9999 (Duress Escalation).",
    ],
    latestReportStatus: "COERCION_DURESS_ESCALATION",
    state: "EN_ROUTE",
    needsOperatorReview: true,
    assignedResponderId: "responder1",
    declinedResponderIds: [],
    createdAt: "2026-10-27T01:38:00Z",
    updatedAt: "2026-10-27T01:41:00Z",
    dispatchedAt: "2026-10-27T01:38:04Z",
    acceptedAt: "2026-10-27T01:38:45Z",
    enRouteAt: "2026-10-27T01:39:30Z",
    onSceneAt: null,
    resolvedAt: null,
  },
  {
    incidentId: "inc-calgary-102",
    sourceOrderId: "ord-2222-0002",
    victimId: "customer2",
    victimName: "Brian Vance",
    victimPhone: "+14035550102",
    homeAddress: "204 Oak St SW, Calgary, AB",
    emergencyContact: {
      name: "Thomas Vance",
      phone: "+14035550192",
      relationship: "Brother",
    },
    incidentCategory: "MEDICAL_EMERGENCY",
    priorityLevel: "PRIORITY_1_CRITICAL_IMMEDIATE",
    suspectStatus: "SUSPECT_FLED_SCENE",
    tacticalFlags: ["PARAMEDIC_CODE_BLUE", "INDICATOR_NOT_MOVING"],
    unrecognized: [],
    coordinates: {
      lat: 51.0642,
      lng: -114.0625,
      accuracyMeters: 5.2,
      capturedAt: "2026-10-27T01:40:10Z",
    },
    fullAddress: "204 Oak St SW, Calgary, AB (Side gate code 1234)",
    covertNotesHistory: ["Front porch light is on, side door unlocked."],
    latestReportStatus: "NEW_REPORT",
    state: "DISPATCHED",
    needsOperatorReview: false,
    assignedResponderId: "responder3",
    declinedResponderIds: [],
    createdAt: "2026-10-27T01:40:12Z",
    updatedAt: "2026-10-27T01:40:15Z",
    dispatchedAt: "2026-10-27T01:40:15Z",
    acceptedAt: null,
    enRouteAt: null,
    onSceneAt: null,
    resolvedAt: null,
  },
  {
    incidentId: "inc-calgary-103",
    sourceOrderId: "ord-2222-0003",
    victimId: "customer3",
    victimName: "Clara Sterling",
    victimPhone: "+14035550103",
    homeAddress: "312 Pine Cres NE, Calgary, AB",
    emergencyContact: {
      name: "Hannah Sterling",
      phone: "+14035550193",
      relationship: "Mother",
    },
    incidentCategory: "UNCLASSIFIED_SILENT_ALARM",
    priorityLevel: "PRIORITY_1_CRITICAL_IMMEDIATE",
    suspectStatus: "UNKNOWN",
    tacticalFlags: ["SILENT_APPROACH_NO_SIRENS", "STAGE_EMS_NEARBY"],
    unrecognized: ["HAWAIIAN_LUAU", "CHILI_FLAKES"],
    coordinates: {
      lat: 51.0728,
      lng: -114.0394,
      accuracyMeters: 6.1,
      capturedAt: "2026-10-27T01:41:00Z",
    },
    fullAddress: "312 Pine Cres NE, Calgary, AB, Unit B",
    covertNotesHistory: ["Garage light blinking, please do not ring doorbell."],
    latestReportStatus: "NEW_REPORT",
    state: "NEEDS_REVIEW",
    needsOperatorReview: true,
    assignedResponderId: null,
    declinedResponderIds: [],
    createdAt: "2026-10-27T01:41:05Z",
    updatedAt: "2026-10-27T01:41:05Z",
    dispatchedAt: null,
    acceptedAt: null,
    enRouteAt: null,
    onSceneAt: null,
    resolvedAt: null,
  },
  {
    incidentId: "inc-calgary-104",
    sourceOrderId: "ord-2222-0004",
    victimId: "customer4",
    victimName: "David Kovic",
    victimPhone: "+14035550104",
    homeAddress: "418 Cedar Blvd SE, Calgary, AB",
    emergencyContact: {
      name: "Mark Kovic",
      phone: "+14035550194",
      relationship: "Father",
    },
    incidentCategory: "DOMESTIC_DISTURBANCE",
    priorityLevel: "PRIORITY_2_URGENT",
    suspectStatus: "SUSPECT_ON_SCENE_UNARMED",
    tacticalFlags: ["CHILDREN_PRESENT_IN_RESIDENCE"],
    unrecognized: [],
    coordinates: {
      lat: 51.0315,
      lng: -114.0512,
      accuracyMeters: 5.0,
      capturedAt: "2026-10-27T01:36:00Z",
    },
    fullAddress: "418 Cedar Blvd SE, Calgary, AB",
    covertNotesHistory: ["Please call upon arrival at corner."],
    latestReportStatus: "SITUATION_UPDATE",
    state: "AWAITING_RESPONDER",
    needsOperatorReview: false,
    assignedResponderId: null,
    declinedResponderIds: [],
    createdAt: "2026-10-27T01:36:00Z",
    updatedAt: "2026-10-27T01:39:00Z",
    dispatchedAt: null,
    acceptedAt: null,
    enRouteAt: null,
    onSceneAt: null,
    resolvedAt: null,
  },
  {
    incidentId: "inc-calgary-105",
    sourceOrderId: "ord-2222-0005",
    victimId: "customer5",
    victimName: "Elena Rostova",
    victimPhone: "+14035550105",
    homeAddress: "529 Birch Lane NW, Calgary, AB",
    emergencyContact: {
      name: "Nadia Rostova",
      phone: "+14035550195",
      relationship: "Partner",
    },
    incidentCategory: "UNLAWFUL_CONFINEMENT_OR_STALKING",
    priorityLevel: "PRIORITY_3_LOW",
    suspectStatus: "SUSPECT_FLED_SCENE",
    tacticalFlags: ["SILENT_APPROACH_NO_SIRENS"],
    unrecognized: [],
    coordinates: {
      lat: 51.0812,
      lng: -114.1045,
      accuracyMeters: 3.8,
      capturedAt: "2026-10-27T01:20:00Z",
    },
    fullAddress: "529 Birch Lane NW, Calgary, AB",
    covertNotesHistory: [" Blue sedan left 5 minutes ago heading westbound."],
    latestReportStatus: "NEW_REPORT",
    state: "ON_SCENE",
    needsOperatorReview: false,
    assignedResponderId: "responder2",
    declinedResponderIds: [],
    createdAt: "2026-10-27T01:20:00Z",
    updatedAt: "2026-10-27T01:32:00Z",
    dispatchedAt: "2026-10-27T01:20:05Z",
    acceptedAt: "2026-10-27T01:21:00Z",
    enRouteAt: "2026-10-27T01:22:00Z",
    onSceneAt: "2026-10-27T01:32:00Z",
    resolvedAt: null,
  },
]

export const CALGARY_SEED_ASSIGNMENTS: DispatchAssignment[] = [
  {
    assignmentId: "asgn-calgary-01",
    incidentId: "inc-calgary-101",
    orderId: "ord-2222-0001",
    responderId: "responder1",
    priorityLevel: "PRIORITY_1_CRITICAL_IMMEDIATE",
    incidentCategory: "VIOLENT_ASSAULT",
    status: "EN_ROUTE",
    reason: null,
    distanceKm: 0.18,
    assignedAt: "2026-10-27T01:38:04Z",
    updatedAt: "2026-10-27T01:39:30Z",
  },
  {
    assignmentId: "asgn-calgary-02",
    incidentId: "inc-calgary-102",
    orderId: "ord-2222-0002",
    responderId: "responder3",
    priorityLevel: "PRIORITY_1_CRITICAL_IMMEDIATE",
    incidentCategory: "MEDICAL_EMERGENCY",
    status: "DISPATCHED",
    reason: null,
    distanceKm: 0.67,
    assignedAt: "2026-10-27T01:40:15Z",
    updatedAt: "2026-10-27T01:40:15Z",
  },
]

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
      // Fallback handled by caller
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
      // Fallback handled by caller
    }
    return { data: [], liveBackend: false }
  },

  async getAssignments(signal?: AbortSignal): Promise<DispatchAssignment[]> {
    try {
      const res = await fetch(`${API_BASE}/api/v1/dispatch/assignments`, {
        headers: buildAuthHeaders(),
        signal,
      })
      if (res.ok) {
        return (await res.json()) as DispatchAssignment[]
      }
    } catch {
      // Fallback handled by caller
    }
    return []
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
      // Fallback handled by caller for demo state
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
      // Fallback handled by caller for demo state
    }
    return null
  },
}
