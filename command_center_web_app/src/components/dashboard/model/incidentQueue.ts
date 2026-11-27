import type { QueueFilterMode } from "@/components/incident/IncidentQueuePanel"
import {
  CATEGORY_LABELS,
  type Incident,
  type IncidentCategory,
  type ResponderUnit,
} from "@/types"

export interface QueueCriteria {
  query: string
  filterMode: QueueFilterMode
  categoryFilter: IncidentCategory | null
}

const PRIORITY_RANK: Record<Incident["priorityLevel"], number> = {
  PRIORITY_1_CRITICAL_IMMEDIATE: 0,
  PRIORITY_2_URGENT: 1,
  PRIORITY_3_LOW: 2,
}

/** One rule per queue tab. Adding a tab means adding an entry here. */
const FILTER_MODE_RULES: Record<QueueFilterMode, (incident: Incident) => boolean> = {
  ALL_ACTIVE: (inc) => inc.state !== "RESOLVED",
  NEEDS_REVIEW: (inc) => inc.needsOperatorReview,
  P1_CRITICAL: (inc) => inc.priorityLevel === "PRIORITY_1_CRITICAL_IMMEDIATE",
  AWAITING: (inc) =>
    inc.state === "AWAITING_RESPONDER" ||
    inc.state === "NEEDS_REVIEW" ||
    inc.assignedResponderId === null,
  RESOLVED: (inc) => inc.state === "RESOLVED",
}

export function isDuress(incident: Incident): boolean {
  return (
    incident.latestReportStatus === "COERCION_DURESS_ESCALATION" ||
    incident.tacticalFlags.includes("COERCION_DURESS_ALERT")
  )
}

/** Free-text search over the fields a dispatcher is likely to type. `normalizedQuery` is trimmed and lower-case. */
function matchesSearch(incident: Incident, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true
  const category = CATEGORY_LABELS[incident.incidentCategory]
  const haystack = [
    incident.incidentId,
    incident.sourceOrderId,
    incident.victimName,
    incident.victimPhone,
    incident.fullAddress,
    incident.assignedResponderId ?? "",
    category.label,
    category.pizzaCode,
    ...incident.tacticalFlags,
  ]
    .join(" ")
    .toLowerCase()
  return haystack.includes(normalizedQuery)
}

/** Duress first, then operator review, then priority, then most recently updated. */
export function compareByUrgency(a: Incident, b: Incident): number {
  const aDuress = isDuress(a)
  if (aDuress !== isDuress(b)) return aDuress ? -1 : 1

  if (a.needsOperatorReview !== b.needsOperatorReview) {
    return a.needsOperatorReview ? -1 : 1
  }

  const priorityDiff = PRIORITY_RANK[a.priorityLevel] - PRIORITY_RANK[b.priorityLevel]
  if (priorityDiff !== 0) return priorityDiff

  return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
}

/** The incidents shown in the queue and on the map, filtered and in urgency order. */
export function buildIncidentQueue(incidents: Incident[], criteria: QueueCriteria): Incident[] {
  const query = criteria.query.trim().toLowerCase()
  const matchesMode = FILTER_MODE_RULES[criteria.filterMode]
  return incidents
    .filter(
      (inc) =>
        matchesMode(inc) &&
        (!criteria.categoryFilter || inc.incidentCategory === criteria.categoryFilter) &&
        matchesSearch(inc, query)
    )
    .sort(compareByUrgency)
}

export interface IncidentCounts {
  needsReview: number
  p1Critical: number
  archived: number
}

export function countIncidents(incidents: Incident[]): IncidentCounts {
  let needsReview = 0
  let p1Critical = 0
  let archived = 0
  for (const inc of incidents) {
    if (inc.state === "RESOLVED") {
      archived += 1
      continue
    }
    if (inc.needsOperatorReview) needsReview += 1
    if (inc.priorityLevel === "PRIORITY_1_CRITICAL_IMMEDIATE") p1Critical += 1
  }
  return { needsReview, p1Critical, archived }
}

export function countAvailableResponders(responders: ResponderUnit[]): number {
  return responders.filter((r) => r.state === "AVAILABLE").length
}
