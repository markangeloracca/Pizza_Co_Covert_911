import { PlusCircle, SearchX } from "lucide-react"
import type { Incident, ResponderUnit } from "@/types"
import { ArchiveIncidentRow } from "./ArchiveIncidentRow"

interface ArchiveIncidentListProps {
  incidents: Incident[]
  totalArchivedCount: number
  selectedIncidentId: string | null
  responderById: Map<string, ResponderUnit>
  onSelectIncident: (incidentId: string) => void
  onResetFilters: () => void
  onSeedSampleArchivedIncidents?: () => void
}

export function ArchiveIncidentList({
  incidents,
  totalArchivedCount,
  selectedIncidentId,
  responderById,
  onSelectIncident,
  onResetFilters,
  onSeedSampleArchivedIncidents,
}: ArchiveIncidentListProps) {
  return (
    <div
      aria-label="Archived Incidents List"
      className="flex min-h-0 flex-col overflow-y-auto bg-muted/10 lg:col-span-5"
    >
      {incidents.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-muted">
            <SearchX className="size-5 text-muted-foreground" aria-hidden />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-foreground">
              {totalArchivedCount === 0
                ? "No archived incidents recorded yet"
                : "No archived incidents match your search/filters"}
            </p>
            <p className="max-w-xs text-xs text-muted-foreground">
              {totalArchivedCount === 0
                ? "Incidents appear here automatically once a responder marks an incident RESOLVED or a caller cancels with a verified safe PIN."
                : "Try clearing your search query or switching the disposition filter to All Archived."}
            </p>
          </div>
          {totalArchivedCount === 0 && onSeedSampleArchivedIncidents && (
            <button
              type="button"
              onClick={onSeedSampleArchivedIncidents}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
            >
              <PlusCircle className="size-3.5" aria-hidden />
              <span>Load Sample Archive Cases</span>
            </button>
          )}
          {totalArchivedCount > 0 && (
            <button
              type="button"
              onClick={onResetFilters}
              className="rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
            >
              Reset Archive Filters
            </button>
          )}
        </div>
      ) : (
        <ul className="space-y-2 p-3" role="listbox">
          {incidents.map((inc) => (
            <ArchiveIncidentRow
              key={inc.incidentId}
              incident={inc}
              assignedUnit={
                inc.assignedResponderId
                  ? responderById.get(inc.assignedResponderId)
                  : undefined
              }
              isSelected={selectedIncidentId === inc.incidentId}
              onSelect={onSelectIncident}
            />
          ))}
        </ul>
      )}
    </div>
  )
}
