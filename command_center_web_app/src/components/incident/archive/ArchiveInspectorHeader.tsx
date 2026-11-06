import { ClipboardCheck, Copy, Download, Navigation } from "lucide-react"
import { CategoryIcon } from "@/components/incident/IncidentQueuePanel"
import {
  CATEGORY_LABELS,
  PRIORITY_META,
  SUSPECT_META,
  type Incident,
} from "@/types"

interface ArchiveInspectorHeaderProps {
  incident: Incident
  copiedId: string | null
  onLocateIncidentOnMap: (incident: Incident) => void
  onCopySummary: (incident: Incident) => void
  onDownloadJson: (incident: Incident) => void
}

export function ArchiveInspectorHeader({
  incident,
  copiedId,
  onLocateIncidentOnMap,
  onCopySummary,
  onDownloadJson,
}: ArchiveInspectorHeaderProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              PRIORITY_META[incident.priorityLevel].badgeClass
            }`}
          >
            {PRIORITY_META[incident.priorityLevel].label}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-xs font-medium text-foreground">
            <CategoryIcon
              category={incident.incidentCategory}
              className="size-3.5"
            />
            {CATEGORY_LABELS[incident.incidentCategory].label}
          </span>
          <span className="rounded-full bg-muted px-2.5 py-0.5 font-mono text-[11px] font-semibold text-muted-foreground">
            ID: {incident.incidentId}
          </span>
        </div>

        <h3 className="text-lg font-bold tracking-tight text-foreground">
          {incident.victimName} — {incident.fullAddress}
        </h3>

        <p className="text-xs text-muted-foreground">
          Source Order:{" "}
          <code className="font-mono text-foreground">
            {incident.sourceOrderId}
          </code>{" "}
          · Suspect Status:{" "}
          <span className="font-semibold text-foreground">
            {SUSPECT_META[incident.suspectStatus]?.label ??
              incident.suspectStatus}
          </span>
        </p>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        {incident.coordinates && (
          <button
            type="button"
            onClick={() => onLocateIncidentOnMap(incident)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/20"
          >
            <Navigation className="size-3.5" aria-hidden />
            <span>Locate on Map</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onCopySummary(incident)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
        >
          {copiedId === incident.incidentId ? (
            <ClipboardCheck className="size-3.5 text-emerald-500" aria-hidden />
          ) : (
            <Copy className="size-3.5" aria-hidden />
          )}
          <span>Copy Summary</span>
        </button>
        <button
          type="button"
          onClick={() => onDownloadJson(incident)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
        >
          <Download className="size-3.5" aria-hidden />
          <span>Export JSON</span>
        </button>
      </div>
    </div>
  )
}
