/**
 * How the dashboard mirrors a dispatcher action locally when the command center did not return
 * the updated record (for example, it is offline). Each function matches what the service does.
 */
import { haversineDistanceKm } from "@/services/api"
import type {
  DispatchAssignment,
  Incident,
  ResponderUnit,
  TriageOverrideRequest,
} from "@/types"

export interface ActivatedUnit {
  responderId: string
  callsign: string
  lat: number
  lng: number
}

export function markDispatched(incident: Incident, responderId: string, nowIso: string): Incident {
  return {
    ...incident,
    assignedResponderId: responderId,
    state: "DISPATCHED",
    needsOperatorReview: false,
    dispatchedAt: nowIso,
    updatedAt: nowIso,
  }
}

/** Reserves the new unit and releases the unit that held the incident before, as the command center does. */
export function reassignResponders(
  responders: ResponderUnit[],
  incidentId: string,
  responderId: string,
  previousResponderId: string | null,
  nowIso: string
): ResponderUnit[] {
  return responders.map((r) => {
    if (r.responderId === responderId) {
      return { ...r, state: "RESERVED", assignedIncidentId: incidentId, updatedAt: nowIso }
    }
    if (
      r.responderId === previousResponderId &&
      r.assignedIncidentId === incidentId &&
      (r.state === "RESERVED" || r.state === "BUSY")
    ) {
      return { ...r, state: "AVAILABLE", assignedIncidentId: null, updatedAt: nowIso }
    }
    return r
  })
}

function distanceKm(incident?: Incident, responder?: ResponderUnit): number | null {
  if (!incident?.coordinates || responder?.lat == null || responder?.lng == null) return null
  return haversineDistanceKm(
    incident.coordinates.lat,
    incident.coordinates.lng,
    responder.lat,
    responder.lng
  )
}

export function buildManualAssignment(params: {
  incidentId: string
  responderId: string
  incident?: Incident
  responder?: ResponderUnit
  operatorUsername: string
  nowIso: string
}): DispatchAssignment {
  const { incidentId, responderId, incident, responder, operatorUsername, nowIso } = params
  return {
    assignmentId: `asg-${Date.now()}`,
    incidentId,
    orderId: incident?.sourceOrderId ?? "ord-manual",
    responderId,
    priorityLevel: incident?.priorityLevel ?? "PRIORITY_1_CRITICAL_IMMEDIATE",
    incidentCategory: incident?.incidentCategory ?? "VIOLENT_ASSAULT",
    status: "DISPATCHED",
    reason: `Manual operator dispatch (${operatorUsername})`,
    distanceKm: distanceKm(incident, responder),
    assignedAt: nowIso,
    updatedAt: nowIso,
  }
}

export function applyTriageOverride(
  incident: Incident,
  payload: TriageOverrideRequest,
  operatorUsername: string,
  nowIso: string
): Incident {
  const clearedReview = payload.clearOperatorReview === true
  const needsOperatorReview = clearedReview ? false : incident.needsOperatorReview
  const state =
    incident.state === "NEEDS_REVIEW" && !needsOperatorReview
      ? incident.assignedResponderId
        ? "DISPATCHED"
        : "AWAITING_RESPONDER"
      : incident.state
  return {
    ...incident,
    incidentCategory: payload.incidentCategory ?? incident.incidentCategory,
    priorityLevel: payload.priorityLevel ?? incident.priorityLevel,
    suspectStatus: payload.suspectStatus ?? incident.suspectStatus,
    needsOperatorReview,
    state,
    unrecognized: clearedReview ? [] : incident.unrecognized,
    declinedResponderIds: payload.resetDeclinedResponders ? [] : incident.declinedResponderIds,
    covertNotesHistory: payload.operatorNotes
      ? [
          ...incident.covertNotesHistory,
          `[OPERATOR ${operatorUsername.toUpperCase()}]: ${payload.operatorNotes}`,
        ]
      : incident.covertNotesHistory,
    updatedAt: nowIso,
  }
}

export function availableUnit(unit: ActivatedUnit, nowIso: string): ResponderUnit {
  return {
    responderId: unit.responderId,
    callsign: unit.callsign,
    state: "AVAILABLE",
    lat: unit.lat,
    lng: unit.lng,
    assignedIncidentId: null,
    updatedAt: nowIso,
  }
}
