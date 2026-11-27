import { CheckCircle2, Radio, Siren, Timer, XCircle } from "lucide-react"
import { CategoryIcon } from "@/components/incident/IncidentQueuePanel"
import {
  CATEGORY_LABELS,
  PRIORITY_META,
  type Incident,
  type ResponderUnit,
} from "@/types"
import {
  formatDurationMs,
  getIncidentDisposition,
  getIncidentDurationMs,
} from "./archiveUtils"

interface ArchiveIncidentRowProps {
  incident: Incident
  assignedUnit?: ResponderUnit
  isSelected: boolean
  onSelect: (incidentId: string) => void
}

export function ArchiveIncidentRow({
  incident,
  assignedUnit,
  isSelected,
  onSelect,
}: ArchiveIncidentRowProps) {
  const disposition = getIncidentDisposition(incident)
  const prioMeta = PRIORITY_META[incident.priorityLevel]
  const catMeta = CATEGORY_LABELS[incident.incidentCategory]
  const durationStr = formatDurationMs(getIncidentDurationMs(incident))
  const closedAtIso = incident.resolvedAt ?? incident.updatedAt

  return (
    <li
      role="option"
      aria-selected={isSelected}
      data-testid="archive-row"
      data-incident-id={incident.incidentId}
    >
      <button
        type="button"
        onClick={() => onSelect(incident.incidentId)}
        className={`flex w-full flex-col gap-2 rounded-xl border p-3.5 text-left transition-all ${
          isSelected
            ? "border-primary bg-primary/8 shadow-sm ring-1 ring-primary/30"
            : "border-border/80 bg-card hover:border-foreground/25 hover:bg-muted/40"
        }`}
      >
        {/* Top Row: Disposition + Priority + Category + Duration */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {disposition === "CANCELLED" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-300">
                <XCircle className="size-3" aria-hidden />
                CANCELLED · SAFE PIN
              </span>
            ) : disposition === "DURESS_RESOLVED" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-bold text-red-700 ring-1 ring-red-500/30 dark:text-red-300">
                <Siren className="size-3" aria-hidden />
                DURESS 9999 · RESOLVED
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-300">
                <CheckCircle2 className="size-3" aria-hidden />
                COMPLETED
              </span>
            )}

            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${prioMeta.badgeClass}`}
            >
              {prioMeta.shortLabel}
            </span>

            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 px-2 py-0.5 text-[10px] font-medium text-foreground/90">
              <CategoryIcon
                category={incident.incidentCategory}
                className="size-3"
              />
              {catMeta.shortLabel}
            </span>
          </div>

          <span className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">
            <Timer className="size-3" aria-hidden />
            {durationStr}
          </span>
        </div>

        {/* Victim & Address */}
        <div>
          <p className="truncate text-sm font-semibold text-foreground">
            {incident.victimName || "Unknown Subject"}{" "}
            <span className="font-normal text-muted-foreground">
              · {incident.victimPhone}
            </span>
          </p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {incident.fullAddress}
          </p>
        </div>

        {/* Footer: Responder + Closed Timestamp + ID */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Radio className="size-3 text-sky-500" aria-hidden />
            {assignedUnit ? (
              <span className="font-medium text-foreground/90">
                {assignedUnit.callsign} ({assignedUnit.responderId})
              </span>
            ) : incident.assignedResponderId ? (
              <span className="font-medium text-foreground/90">
                {incident.assignedResponderId}
              </span>
            ) : (
              <span>No unit assigned</span>
            )}
          </span>

          <span className="font-mono text-[10px]">
            Closed{" "}
            {new Date(closedAtIso).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}{" "}
            · #{incident.incidentId.slice(-6)}
          </span>
        </div>
      </button>
    </li>
  )
}
