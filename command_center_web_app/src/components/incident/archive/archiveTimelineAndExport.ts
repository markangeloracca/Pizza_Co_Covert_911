import {
  CATEGORY_LABELS,
  PRIORITY_META,
  SUSPECT_META,
  type DispatchAssignment,
  type Incident,
  type ResponderUnit,
} from "@/types"
import {
  computeTrailDistanceMeters,
  formatDurationMs,
  getIncidentDisposition,
  getIncidentDurationMs,
} from "./archiveMetrics"
import type { TimelineAuditEvent } from "./types"

export function buildIncidentAuditTimeline(
  incident: Incident,
  assignments: DispatchAssignment[],
  responderById: Map<string, ResponderUnit>
): TimelineAuditEvent[] {
  const events: TimelineAuditEvent[] = []
  const catMeta = CATEGORY_LABELS[incident.incidentCategory]
  const prioMeta = PRIORITY_META[incident.priorityLevel]
  const suspectMeta = SUSPECT_META[incident.suspectStatus]

  events.push({
    id: `${incident.incidentId}-created`,
    timestamp: incident.createdAt,
    title: "Covert Order Decoded & Triaged",
    detail: `${catMeta.label} (${catMeta.pizzaCode}) · ${prioMeta.shortLabel} (${prioMeta.sizeCode}) · ${suspectMeta.label}`,
    tone:
      incident.priorityLevel === "PRIORITY_1_CRITICAL_IMMEDIATE"
        ? "critical"
        : "info",
  })

  if (
    incident.latestReportStatus === "COERCION_DURESS_ESCALATION" ||
    incident.tacticalFlags.includes("COERCION_DURESS_ALERT")
  ) {
    events.push({
      id: `${incident.incidentId}-duress`,
      timestamp: incident.dispatchedAt ?? incident.createdAt,
      title: "Universal Duress PIN 9999 Escalation",
      detail:
        "Victim entered coercion code 9999. Customer UI displayed decoy cancellation receipt; dispatch escalated to P1 Critical silent approach.",
      tone: "critical",
    })
  }

  const incidentAssignments = assignments
    .filter((a) => a.incidentId === incident.incidentId)
    .sort(
      (a, b) =>
        new Date(a.updatedAt || a.assignedAt).getTime() -
        new Date(b.updatedAt || b.assignedAt).getTime()
    )

  for (const asg of incidentAssignments) {
    const unit = responderById.get(asg.responderId)
    const unitLabel = unit
      ? `${unit.callsign} (${asg.responderId})`
      : asg.responderId
    const distText =
      asg.distanceKm != null ? ` · ${asg.distanceKm.toFixed(2)} km away` : ""
    const reasonText = asg.reason ? ` — ${asg.reason}` : ""
    const ts = asg.updatedAt || asg.assignedAt

    if (asg.status === "DECLINED") {
      events.push({
        id: asg.assignmentId,
        timestamp: ts,
        title: `Responder Declined Assignment (${unitLabel})`,
        detail: `Unit released and incident re-queued for next nearest unit${reasonText}`,
        tone: "warning",
      })
    } else if (asg.status === "CANCELLED") {
      events.push({
        id: asg.assignmentId,
        timestamp: ts,
        title: "Verified Caller Safe-PIN Cancellation",
        detail: `Order ${asg.orderId} cancelled with verified PIN${reasonText}`,
        tone: "warning",
      })
    } else if (asg.status === "RESOLVED") {
      events.push({
        id: asg.assignmentId,
        timestamp: ts,
        title: `Incident Resolved by ${unitLabel}`,
        detail: `Field intervention completed and unit returned to AVAILABLE${reasonText}`,
        tone: "success",
      })
    } else {
      events.push({
        id: asg.assignmentId,
        timestamp: ts,
        title: `Dispatch Status → ${asg.status} (${unitLabel})`,
        detail: `Order ${asg.orderId}${distText}${reasonText}`,
        tone: "info",
      })
    }
  }

  const hasStatusInAssignments = (st: string) =>
    incidentAssignments.some((a) => a.status === st)

  const assignedUnit = incident.assignedResponderId
    ? responderById.get(incident.assignedResponderId)
    : undefined
  const assignedLabel = assignedUnit
    ? `${assignedUnit.callsign} (${incident.assignedResponderId})`
    : incident.assignedResponderId ?? "Assigned Unit"

  if (incident.dispatchedAt && !hasStatusInAssignments("DISPATCHED")) {
    events.push({
      id: `${incident.incidentId}-dispatched`,
      timestamp: incident.dispatchedAt,
      title: `Responder Dispatched (${assignedLabel})`,
      detail: `Haversine nearest unit reserved for incident ${incident.incidentId}`,
      tone: "info",
    })
  }
  if (incident.acceptedAt && !hasStatusInAssignments("ACCEPTED")) {
    events.push({
      id: `${incident.incidentId}-accepted`,
      timestamp: incident.acceptedAt,
      title: `Dispatch Accepted (${assignedLabel})`,
      detail: "Responder acknowledged tactical briefing and locked assignment.",
      tone: "info",
    })
  }
  if (incident.enRouteAt && !hasStatusInAssignments("EN_ROUTE")) {
    events.push({
      id: `${incident.incidentId}-enroute`,
      timestamp: incident.enRouteAt,
      title: `Unit En Route (${assignedLabel})`,
      detail: `Approaching ${incident.fullAddress}`,
      tone: "info",
    })
  }
  if (incident.onSceneAt && !hasStatusInAssignments("ON_SCENE")) {
    events.push({
      id: `${incident.incidentId}-onscene`,
      timestamp: incident.onSceneAt,
      title: `Unit Arrived On Scene (${assignedLabel})`,
      detail: `Active field intervention at ${incident.fullAddress}`,
      tone: "info",
    })
  }

  const trail = incident.locationHistory ?? []
  if (trail.length > 1) {
    const firstFix = trail[0]
    const lastFix = trail[trail.length - 1]
    const movedMeters = computeTrailDistanceMeters(incident)
    events.push({
      id: `${incident.incidentId}-gps-trail`,
      timestamp:
        lastFix.capturedAt ?? incident.resolvedAt ?? incident.updatedAt,
      title: `Caller Live GPS Tracking Summarized (${trail.length} fixes)`,
      detail: `Tracked ${movedMeters}m total caller movement from (${firstFix.lat.toFixed(
        4
      )}, ${firstFix.lng.toFixed(4)}) to (${lastFix.lat.toFixed(
        4
      )}, ${lastFix.lng.toFixed(4)}). Tracking halted upon resolution.`,
      tone: "neutral",
    })
  }

  if (
    incident.resolvedAt &&
    !hasStatusInAssignments("RESOLVED") &&
    !hasStatusInAssignments("CANCELLED")
  ) {
    const isCancelled =
      incident.latestReportStatus === "CANCELLATION_REQUESTED"
    events.push({
      id: `${incident.incidentId}-resolved`,
      timestamp: incident.resolvedAt,
      title: isCancelled
        ? "Incident Closed — Verified Caller PIN Cancellation"
        : `Incident Resolved & Archived (${assignedLabel})`,
      detail: isCancelled
        ? "Caller provided valid safe cancellation PIN; dispatch stood down."
        : "Emergency response concluded and archived for after-action review.",
      tone: isCancelled ? "warning" : "success",
    })
  }

  return events.sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  )
}

export function formatAfterActionTextReport(
  inc: Incident,
  responderById: Map<string, ResponderUnit>
): string {
  const disp = getIncidentDisposition(inc)
  const totalDur = formatDurationMs(getIncidentDurationMs(inc))
  const unit = inc.assignedResponderId
    ? responderById.get(inc.assignedResponderId)
    : undefined

  return [
    `PIZZA CO. COMMAND CENTER — AFTER-ACTION INCIDENT REPORT`,
    `Incident ID: ${inc.incidentId} | Source Order: ${inc.sourceOrderId}`,
    `Disposition: ${disp} | State: ${inc.state}`,
    `Category: ${CATEGORY_LABELS[inc.incidentCategory].label} (${CATEGORY_LABELS[inc.incidentCategory].pizzaCode})`,
    `Priority: ${PRIORITY_META[inc.priorityLevel].label}`,
    `Subject: ${inc.victimName} (${inc.victimPhone}) — ${inc.fullAddress}`,
    `Assigned Unit: ${unit ? `${unit.callsign} (${unit.responderId})` : inc.assignedResponderId ?? "Unassigned"}`,
    `Reported At: ${inc.createdAt} | Closed At: ${inc.resolvedAt ?? inc.updatedAt} | Duration: ${totalDur}`,
    `Tactical Flags: ${inc.tacticalFlags.join(", ") || "None"}`,
    `Notes History: ${inc.covertNotesHistory.join(" | ") || "None"}`,
  ].join("\n")
}

export function buildAfterActionJsonPayload(
  inc: Incident,
  timeline: TimelineAuditEvent[]
) {
  return {
    exportedAt: new Date().toISOString(),
    disposition: getIncidentDisposition(inc),
    totalDurationFormatted: formatDurationMs(getIncidentDurationMs(inc)),
    callerTrailDistanceMeters: computeTrailDistanceMeters(inc),
    incident: inc,
    chronologicalAuditTimeline: timeline,
  }
}
