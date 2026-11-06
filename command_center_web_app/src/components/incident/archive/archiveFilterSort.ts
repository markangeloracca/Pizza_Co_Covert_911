import {
  CATEGORY_LABELS,
  PRIORITY_META,
  TACTICAL_FLAG_META,
  type Incident,
  type PriorityLevel,
  type ResponderUnit,
} from "@/types"
import { getIncidentDisposition, getIncidentDurationMs } from "./archiveMetrics"
import type { ArchiveFilterState } from "./types"

const PRIORITY_RANK: Record<PriorityLevel, number> = {
  PRIORITY_1_CRITICAL_IMMEDIATE: 0,
  PRIORITY_2_URGENT: 1,
  PRIORITY_3_LOW: 2,
}

export function filterAndSortArchivedIncidents(
  archivedIncidents: Incident[],
  filters: ArchiveFilterState,
  responderById: Map<string, ResponderUnit>
): Incident[] {
  const { searchQuery, dispositionFilter, categoryFilter, sortOrder } = filters
  const q = searchQuery.trim().toLowerCase()

  return archivedIncidents
    .filter((inc) => {
      const disposition = getIncidentDisposition(inc)
      if (dispositionFilter === "COMPLETED" && disposition === "CANCELLED") {
        return false
      }
      if (dispositionFilter === "CANCELLED" && disposition !== "CANCELLED") {
        return false
      }
      if (
        dispositionFilter === "DURESS_9999" &&
        disposition !== "DURESS_RESOLVED"
      ) {
        return false
      }
      if (
        dispositionFilter === "P1_CRITICAL" &&
        inc.priorityLevel !== "PRIORITY_1_CRITICAL_IMMEDIATE"
      ) {
        return false
      }
      if (categoryFilter !== "ALL" && inc.incidentCategory !== categoryFilter) {
        return false
      }
      if (!q) return true

      const assignedUnit = inc.assignedResponderId
        ? responderById.get(inc.assignedResponderId)
        : undefined
      const flagLabels = inc.tacticalFlags.map(
        (f) => TACTICAL_FLAG_META[f]?.label ?? f
      )

      const haystack = [
        inc.incidentId,
        inc.sourceOrderId,
        inc.victimId,
        inc.victimName,
        inc.victimPhone,
        inc.fullAddress,
        inc.homeAddress,
        inc.assignedResponderId ?? "",
        assignedUnit?.callsign ?? "",
        CATEGORY_LABELS[inc.incidentCategory].label,
        CATEGORY_LABELS[inc.incidentCategory].shortLabel,
        CATEGORY_LABELS[inc.incidentCategory].pizzaCode,
        PRIORITY_META[inc.priorityLevel].label,
        PRIORITY_META[inc.priorityLevel].shortLabel,
        disposition === "CANCELLED"
          ? "cancelled safe pin"
          : disposition === "DURESS_RESOLVED"
            ? "duress 9999 coerced resolved completed"
            : "completed resolved",
        ...inc.tacticalFlags,
        ...flagLabels,
        ...inc.unrecognized,
        ...inc.covertNotesHistory,
      ]
        .join(" ")
        .toLowerCase()

      return haystack.includes(q)
    })
    .sort((a, b) => {
      const aClosedMs = new Date(a.resolvedAt ?? a.updatedAt).getTime()
      const bClosedMs = new Date(b.resolvedAt ?? b.updatedAt).getTime()

      switch (sortOrder) {
        case "RESOLVED_NEWEST":
          return bClosedMs - aClosedMs
        case "RESOLVED_OLDEST":
          return aClosedMs - bClosedMs
        case "CREATED_NEWEST":
          return (
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          )
        case "PRIORITY_HIGHEST": {
          const aDuress = getIncidentDisposition(a) === "DURESS_RESOLVED"
          const bDuress = getIncidentDisposition(b) === "DURESS_RESOLVED"
          if (aDuress !== bDuress) return aDuress ? -1 : 1
          const prioDiff =
            PRIORITY_RANK[a.priorityLevel] - PRIORITY_RANK[b.priorityLevel]
          if (prioDiff !== 0) return prioDiff
          return bClosedMs - aClosedMs
        }
        case "DURATION_LONGEST": {
          const aDur = getIncidentDurationMs(a) ?? -1
          const bDur = getIncidentDurationMs(b) ?? -1
          if (bDur !== aDur) return bDur - aDur
          return bClosedMs - aClosedMs
        }
        case "DURATION_SHORTEST": {
          const aDur = getIncidentDurationMs(a) ?? Number.MAX_SAFE_INTEGER
          const bDur = getIncidentDurationMs(b) ?? Number.MAX_SAFE_INTEGER
          if (aDur !== bDur) return aDur - bDur
          return bClosedMs - aClosedMs
        }
        default:
          return bClosedMs - aClosedMs
      }
    })
}
