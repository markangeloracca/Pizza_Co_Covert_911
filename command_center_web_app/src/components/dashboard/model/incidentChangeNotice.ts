import { CATEGORY_LABELS, type Incident } from "@/types"

export interface IncidentNotice {
  tone: "error" | "info" | "warning"
  title: string
  description: string
}

function hasSituationUpdate(existing: Incident, incoming: Incident): boolean {
  return (
    existing.sourceOrderId !== incoming.sourceOrderId ||
    incoming.covertNotesHistory.length > existing.covertNotesHistory.length ||
    incoming.tacticalFlags.length > existing.tacticalFlags.length ||
    existing.priorityLevel !== incoming.priorityLevel ||
    existing.incidentCategory !== incoming.incidentCategory ||
    existing.suspectStatus !== incoming.suspectStatus
  )
}

/**
 * What the dispatcher should be told when the command center pushes an incident.
 * Returns null when nothing worth announcing changed. Rules are checked in order and the first match wins.
 */
export function describeIncidentChange(
  existing: Incident | undefined,
  incoming: Incident
): IncidentNotice | null {
  const where = `${incoming.victimName} · ${incoming.fullAddress}`

  if (!existing) {
    return {
      tone: "error",
      title: `Incoming ${CATEGORY_LABELS[incoming.incidentCategory].label}`,
      description: where,
    }
  }
  if (
    incoming.latestReportStatus === "COERCION_DURESS_ESCALATION" &&
    existing.latestReportStatus !== "COERCION_DURESS_ESCALATION"
  ) {
    return {
      tone: "error",
      title: `DURESS PIN 9999 Escalation (${incoming.incidentId})`,
      description: `${incoming.victimName} · Escalated to P1 Critical Immediate`,
    }
  }
  if (existing.state !== incoming.state) {
    return {
      tone: "info",
      title: `Incident ${incoming.incidentId} → ${incoming.state}`,
      description: `${incoming.victimName}${
        incoming.assignedResponderId ? ` · Unit ${incoming.assignedResponderId}` : ""
      }`,
    }
  }
  if (
    existing.assignedResponderId !== incoming.assignedResponderId &&
    incoming.assignedResponderId
  ) {
    return {
      tone: "info",
      title: `Incident ${incoming.incidentId} assigned to Unit ${incoming.assignedResponderId}`,
      description: where,
    }
  }
  if (hasSituationUpdate(existing, incoming)) {
    return {
      tone: "warning",
      title: `Situation Update (${incoming.incidentId})`,
      description: where,
    }
  }
  return null
}
