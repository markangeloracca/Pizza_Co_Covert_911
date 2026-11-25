import type { DispatchAssignment, Incident, ResponderUnit } from "@/types"

/**
 * One card in the Incident Response Timeline.
 *
 * - `done`: a lifecycle step that happened (dispatched, accepted, ...).
 * - `setback`: the dispatch was declined, released, reassigned or cancelled.
 * - `resolved`: the incident was closed.
 * - `waiting`: the incident is open and no responder holds it.
 * - `pending`: an expected next step that hasn't happened yet.
 */
export type TimelineStepKind =
  | "done"
  | "setback"
  | "resolved"
  | "waiting"
  | "pending"

export interface TimelineStep {
  id: string
  label: string
  kind: TimelineStepKind
  time: string | null
  /** Dispatch attempt this step belongs to (1-based), if any. */
  attempt: number | null
  responderLabel: string | null
  detail: string | null
}

type LifecycleStatus =
  | "DISPATCHED"
  | "ACCEPTED"
  | "EN_ROUTE"
  | "ON_SCENE"
  | "RESOLVED"

const LIFECYCLE: LifecycleStatus[] = [
  "DISPATCHED",
  "ACCEPTED",
  "EN_ROUTE",
  "ON_SCENE",
  "RESOLVED",
]

const STATUS_LABELS: Record<string, string> = {
  DISPATCHED: "Dispatched",
  ACCEPTED: "Accepted",
  EN_ROUTE: "En Route",
  ON_SCENE: "On Scene",
  RESOLVED: "Resolved",
  DECLINED: "Declined",
  CANCELLED: "Cancelled",
}

/** Closing events sort before a new dispatch logged in the same millisecond. */
const TIE_BREAK_RANK: Record<string, number> = {
  DECLINED: 0,
  CANCELLED: 0,
  DISPATCHED: 1,
  ACCEPTED: 2,
  EN_ROUTE: 3,
  ON_SCENE: 4,
  RESOLVED: 5,
}

/** The same status for the same unit logged twice this close together is one event. */
const DUPLICATE_WINDOW_MS = 10_000

const OPEN_WITHOUT_RESPONDER = new Set([
  "TRIAGED",
  "NEEDS_REVIEW",
  "AWAITING_RESPONDER",
])

interface RawEvent {
  id: string
  status: string
  responderId: string | null
  time: string
  reason: string | null
}

const toMs = (iso: string) => new Date(iso).getTime()

function collectEvents(
  incident: Incident,
  assignments: DispatchAssignment[]
): RawEvent[] {
  const logged: RawEvent[] = assignments
    .filter((a) => a.incidentId === incident.incidentId)
    .map((a) => ({
      id: a.assignmentId,
      status: a.status,
      responderId: a.responderId,
      time: a.updatedAt || a.assignedAt,
      reason: a.reason,
    }))

  // Fall back to the incident's own timestamps for any step the log is missing
  // (for example when the dashboard is running without a live backend).
  const fallback: [LifecycleStatus, string | null][] = [
    ["DISPATCHED", incident.dispatchedAt],
    ["ACCEPTED", incident.acceptedAt],
    ["EN_ROUTE", incident.enRouteAt],
    ["ON_SCENE", incident.onSceneAt],
    ["RESOLVED", incident.resolvedAt],
  ]
  for (const [status, time] of fallback) {
    if (time && !logged.some((e) => e.status === status)) {
      logged.push({
        id: `${incident.incidentId}-${status}`,
        status,
        responderId: incident.assignedResponderId,
        time,
        reason: null,
      })
    }
  }

  logged.sort(
    (a, b) =>
      toMs(a.time) - toMs(b.time) ||
      (TIE_BREAK_RANK[a.status] ?? 9) - (TIE_BREAK_RANK[b.status] ?? 9)
  )

  // Drop duplicates, such as an optimistic manual dispatch followed by the
  // backend's own record of the same dispatch.
  const events: RawEvent[] = []
  for (const ev of logged) {
    const prev = events[events.length - 1]
    if (
      prev &&
      prev.status === ev.status &&
      prev.responderId === ev.responderId &&
      toMs(ev.time) - toMs(prev.time) < DUPLICATE_WINDOW_MS
    ) {
      continue
    }
    events.push(ev)
  }
  return events
}

/**
 * Builds the full, ordered response history of an incident: every dispatch
 * attempt with its accept, decline, progress and release steps, followed by
 * the steps still expected in the current attempt.
 */
export function buildResponseTimeline(
  incident: Incident,
  assignments: DispatchAssignment[],
  responders: ResponderUnit[]
): TimelineStep[] {
  const callsignById = new Map(responders.map((r) => [r.responderId, r.callsign]))
  const unitLabel = (id: string | null) =>
    id ? (callsignById.get(id) ?? id) : null

  const steps: TimelineStep[] = [
    {
      id: `${incident.incidentId}-triaged`,
      label: "Triaged",
      kind: "done",
      time: incident.createdAt,
      attempt: null,
      responderLabel: null,
      detail: null,
    },
  ]

  let attempt = 0
  /** Responder holding the current attempt, or null between attempts. */
  let activeResponder: string | null = null
  /** Last lifecycle step reached in the current attempt. */
  let lastStatus: LifecycleStatus | null = null
  let closed = false

  for (const ev of collectEvents(incident, assignments)) {
    const label = STATUS_LABELS[ev.status] ?? ev.status.replace(/_/g, " ")
    const base = {
      id: ev.id,
      time: ev.time,
      responderLabel: unitLabel(ev.responderId),
    }

    if (ev.status === "DISPATCHED") {
      const reassignedFrom =
        activeResponder && activeResponder !== ev.responderId
          ? unitLabel(activeResponder)
          : null
      if (activeResponder && activeResponder === ev.responderId) {
        // A re-sent dispatch to the same unit (caller moved, situation update).
        continue
      }
      attempt += 1
      activeResponder = ev.responderId
      lastStatus = "DISPATCHED"
      steps.push({
        ...base,
        label,
        kind: "done",
        attempt,
        detail: reassignedFrom
          ? `Reassigned from ${reassignedFrom}`
          : (ev.reason ?? null),
      })
    } else if (ev.status === "DECLINED") {
      steps.push({
        ...base,
        label: lastStatus && lastStatus !== "DISPATCHED" ? "Released" : label,
        kind: "setback",
        attempt: attempt || null,
        detail: ev.reason || "Unit released; re-queued for dispatch",
      })
      activeResponder = null
      lastStatus = null
    } else if (ev.status === "CANCELLED") {
      steps.push({
        ...base,
        label,
        kind: "setback",
        attempt: attempt || null,
        detail: ev.reason || "Caller cancelled with verified PIN",
      })
      activeResponder = null
      lastStatus = null
      closed = true
    } else if (ev.status === "RESOLVED") {
      steps.push({
        ...base,
        label,
        kind: "resolved",
        attempt: attempt || null,
        detail: ev.reason ?? null,
      })
      activeResponder = null
      lastStatus = "RESOLVED"
      closed = true
    } else {
      steps.push({
        ...base,
        label,
        kind: "done",
        attempt: attempt || null,
        detail: ev.reason ?? null,
      })
      if ((LIFECYCLE as string[]).includes(ev.status)) {
        lastStatus = ev.status as LifecycleStatus
        activeResponder = ev.responderId ?? activeResponder
      }
    }
  }

  if (incident.state === "RESOLVED") {
    if (!closed) {
      steps.push({
        id: `${incident.incidentId}-closed`,
        label: "Resolved",
        kind: "resolved",
        time: incident.resolvedAt ?? incident.updatedAt,
        attempt: attempt || null,
        responderLabel: null,
        detail: null,
      })
    }
    return steps
  }

  // The unit lost the dispatch without a logged decline (went off duty).
  if (activeResponder && OPEN_WITHOUT_RESPONDER.has(incident.state)) {
    steps.push({
      id: `${incident.incidentId}-released-${attempt}`,
      label: "Released",
      kind: "setback",
      time: incident.updatedAt,
      attempt,
      responderLabel: unitLabel(activeResponder),
      detail: "Unit went off duty or was released; flagged for review",
    })
    activeResponder = null
    lastStatus = null
  }

  if (!activeResponder && incident.state === "AWAITING_RESPONDER") {
    steps.push({
      id: `${incident.incidentId}-awaiting`,
      label: "Awaiting Unit",
      kind: "waiting",
      time: null,
      attempt: null,
      responderLabel: null,
      detail: "No available responder nearby",
    })
  }

  // Steps still expected in the current (or next) dispatch attempt.
  const nextIndex = lastStatus ? LIFECYCLE.indexOf(lastStatus) + 1 : 0
  const pendingAttempt = activeResponder ? attempt : attempt + 1
  for (const status of LIFECYCLE.slice(nextIndex)) {
    steps.push({
      id: `${incident.incidentId}-pending-${status}`,
      label: STATUS_LABELS[status],
      kind: "pending",
      time: null,
      attempt: pendingAttempt,
      responderLabel: activeResponder ? unitLabel(activeResponder) : null,
      detail: null,
    })
  }

  return steps
}
