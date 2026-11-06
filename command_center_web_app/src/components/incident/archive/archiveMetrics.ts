import { haversineDistanceKm } from "@/services/api"
import type { Incident } from "@/types"
import type {
  ArchiveStats,
  IncidentDisposition,
  LifecycleStageItem,
} from "./types"

export function getIncidentDisposition(inc: Incident): IncidentDisposition {
  if (inc.latestReportStatus === "CANCELLATION_REQUESTED") {
    return "CANCELLED"
  }
  if (
    inc.latestReportStatus === "COERCION_DURESS_ESCALATION" ||
    inc.tacticalFlags.includes("COERCION_DURESS_ALERT")
  ) {
    return "DURESS_RESOLVED"
  }
  return "COMPLETED"
}

export function getIncidentDurationMs(inc: Incident): number | null {
  const startMs = new Date(inc.createdAt).getTime()
  const endIso = inc.resolvedAt ?? inc.updatedAt
  const endMs = endIso ? new Date(endIso).getTime() : NaN
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    return null
  }
  return endMs - startMs
}

export function formatDurationMs(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return "—"
  const totalSeconds = Math.round(ms / 1000)
  if (totalSeconds < 60) return `${totalSeconds}s`
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  if (minutes < 60) {
    return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`
  }
  const hours = Math.floor(minutes / 60)
  const remMinutes = minutes % 60
  return `${hours}h ${remMinutes}m`
}

export function deltaMsBetween(
  startIso: string | null | undefined,
  endIso: string | null | undefined
): number | null {
  if (!startIso || !endIso) return null
  const a = new Date(startIso).getTime()
  const b = new Date(endIso).getTime()
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null
  return b - a
}

export function computeTrailDistanceMeters(inc: Incident): number {
  const pts = inc.locationHistory ?? []
  if (pts.length < 2) return 0
  let totalKm = 0
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1]
    const curr = pts[i]
    if (
      prev.lat != null &&
      prev.lng != null &&
      curr.lat != null &&
      curr.lng != null
    ) {
      totalKm += haversineDistanceKm(prev.lat, prev.lng, curr.lat, curr.lng)
    }
  }
  return Math.round(totalKm * 1000)
}

export function computeArchiveStats(archivedIncidents: Incident[]): ArchiveStats {
  let completedCount = 0
  let cancelledCount = 0
  let duressCount = 0
  let durationSumMs = 0
  let durationSamples = 0

  for (const inc of archivedIncidents) {
    const disp = getIncidentDisposition(inc)
    if (disp === "CANCELLED") {
      cancelledCount += 1
    } else {
      completedCount += 1
    }
    if (disp === "DURESS_RESOLVED") {
      duressCount += 1
    }
    const dur = getIncidentDurationMs(inc)
    if (dur !== null && dur > 0) {
      durationSumMs += dur
      durationSamples += 1
    }
  }

  const avgDurationMs =
    durationSamples > 0 ? Math.round(durationSumMs / durationSamples) : null

  return {
    total: archivedIncidents.length,
    completedCount,
    cancelledCount,
    duressCount,
    avgDurationMs,
  }
}

export function buildLifecycleStages(incident: Incident): LifecycleStageItem[] {
  const isCancelled = getIncidentDisposition(incident) === "CANCELLED"
  const closedIso = incident.resolvedAt ?? incident.updatedAt

  return [
    {
      label: "Triaged",
      time: incident.createdAt,
      delta: "0s",
    },
    {
      label: "Dispatched",
      time: incident.dispatchedAt,
      delta: formatDurationMs(
        deltaMsBetween(incident.createdAt, incident.dispatchedAt)
      ),
    },
    {
      label: "Accepted",
      time: incident.acceptedAt,
      delta: formatDurationMs(
        deltaMsBetween(
          incident.dispatchedAt ?? incident.createdAt,
          incident.acceptedAt
        )
      ),
    },
    {
      label: "En Route",
      time: incident.enRouteAt,
      delta: formatDurationMs(
        deltaMsBetween(
          incident.acceptedAt ?? incident.dispatchedAt,
          incident.enRouteAt
        )
      ),
    },
    {
      label: "On Scene",
      time: incident.onSceneAt,
      delta: formatDurationMs(
        deltaMsBetween(
          incident.enRouteAt ?? incident.acceptedAt,
          incident.onSceneAt
        )
      ),
    },
    {
      label: isCancelled ? "Cancelled" : "Resolved",
      time: closedIso,
      delta: formatDurationMs(
        deltaMsBetween(incident.onSceneAt ?? incident.createdAt, closedIso)
      ),
    },
  ]
}
