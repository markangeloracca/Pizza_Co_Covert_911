import { CategoryIcon } from "@/components/incident/CategoryIcon"
import {
  CATEGORY_LABELS,
  PRIORITY_META,
  SUSPECT_META,
  type Incident,
} from "@/types"

interface IncidentDialogHeaderProps {
  incident: Incident
}

export function IncidentDialogHeader({ incident }: IncidentDialogHeaderProps) {
  return (
    <header className="space-y-3 pr-10">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
            PRIORITY_META[incident.priorityLevel].badgeClass
          }`}
        >
          {PRIORITY_META[incident.priorityLevel].label}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-3 py-1 text-xs font-medium text-foreground">
          <CategoryIcon
            category={incident.incidentCategory}
            className="size-3.5"
          />
          {CATEGORY_LABELS[incident.incidentCategory].label}
        </span>
        <span className="inline-flex items-center rounded-full bg-sky-500/15 px-2.5 py-1 font-mono text-xs font-semibold text-sky-700 ring-1 ring-sky-500/30 dark:text-sky-300">
          State: {incident.state}
        </span>
      </div>

      <h2
        id="incident-dialog-title"
        className="text-[clamp(1.35rem,1.1rem+1vw,1.75rem)] leading-tight font-semibold tracking-tight text-foreground"
      >
        {incident.victimName} — {incident.fullAddress}
      </h2>

      <p className="text-xs text-muted-foreground">
        Incident ID:{" "}
        <code className="font-mono text-foreground">{incident.incidentId}</code>{" "}
        · Source Order:{" "}
        <code className="font-mono text-foreground">
          {incident.sourceOrderId}
        </code>{" "}
        · Suspect Status:{" "}
        <span className="font-semibold text-foreground">
          {SUSPECT_META[incident.suspectStatus]?.label ??
            incident.suspectStatus}
        </span>
      </p>
    </header>
  )
}
