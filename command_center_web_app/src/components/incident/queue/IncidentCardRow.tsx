import { Navigation, Radio, Siren, Sparkles } from "lucide-react"
import { CategoryIcon } from "@/components/incident/CategoryIcon"
import { formatRouteBadge, type DrivingRoute } from "@/services/routing"
import {
  CATEGORY_LABELS,
  PRIORITY_META,
  TACTICAL_FLAG_META,
  type Incident,
  type PriorityLevel,
  type ResponderUnit,
} from "@/types"
import { analyzeNeedsReview } from "@/utils/needsReviewDiagnostics"

export interface IncidentCardRowProps {
  incident: Incident
  responders: ResponderUnit[]
  assignedUnit?: ResponderUnit
  route?: DrivingRoute
  active: boolean
  isDuress: boolean
  onSelect: () => void
  onHover: (on: boolean) => void
}

export function IncidentCardRow({
  incident,
  responders,
  assignedUnit,
  route,
  active,
  isDuress,
  onSelect,
  onHover,
}: IncidentCardRowProps) {
  const prioMeta = PRIORITY_META[incident.priorityLevel as PriorityLevel]
  const catMeta = CATEGORY_LABELS[incident.incidentCategory]
  const reviewAnalysis = analyzeNeedsReview(incident, responders)

  return (
    <button
      type="button"
      tabIndex={-1}
      data-testid="incident-row"
      data-incident-id={incident.incidentId}
      data-state={incident.state}
      onClick={onSelect}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      className={`flex w-full flex-col gap-2 rounded-xl border p-3.5 text-left transition-all duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
        isDuress
          ? "border-red-500/50 bg-red-500/10 hover:bg-red-500/15"
          : active
            ? "border-foreground/25 bg-muted"
            : "border-border/70 bg-card hover:border-foreground/20 hover:bg-muted/50"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${prioMeta.badgeClass}`}
          >
            {prioMeta.shortLabel}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/70 px-2 py-0.5 text-[11px] font-medium text-foreground/90">
            <CategoryIcon
              category={incident.incidentCategory}
              className="size-3"
            />
            {catMeta.label}
          </span>
          {incident.needsOperatorReview && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-700 ring-1 ring-amber-500/40 dark:text-amber-300">
              NEEDS REVIEW
            </span>
          )}
          {incident.state !== "RESOLVED" &&
            incident.coordinates?.capturedAt && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-300">
                <span
                  className="size-1.5 animate-pulse rounded-full bg-emerald-500"
                  aria-hidden
                />
                LIVE GPS
              </span>
            )}
        </div>
        <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">
          {incident.state}
        </span>
      </div>

      {isDuress && (
        <div className="flex items-center gap-1.5 rounded-lg bg-red-600/20 px-2.5 py-1 text-[11px] font-semibold text-red-700 ring-1 ring-red-500/40 dark:text-red-200">
          <Siren className="size-3.5 shrink-0" aria-hidden />
          <span>DURESS PIN 9999 — Coerced Cancellation Escalation</span>
        </div>
      )}

      {reviewAnalysis.needsReview && reviewAnalysis.shortQueueReason && (
        <div className="flex items-start gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/12 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-200">
          <Sparkles
            className="mt-0.5 size-3.5 shrink-0 text-amber-500"
            aria-hidden
          />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">
              Why Needs Review: {reviewAnalysis.shortQueueReason}
            </p>
            <p className="truncate text-[10px] opacity-85">
              {reviewAnalysis.diagnostics[0]?.recommendedFixSummary ??
                "Click to open 1-click recommended fix"}
            </p>
          </div>
        </div>
      )}

      <div>
        <p className="truncate text-sm font-semibold tracking-tight text-foreground">
          {incident.victimName || "Unknown Subject"}{" "}
          <span className="font-normal text-muted-foreground">
            · {incident.victimPhone}
          </span>
        </p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {incident.fullAddress}
        </p>
      </div>

      {/* Tactical Flags */}
      {incident.tacticalFlags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {incident.tacticalFlags.slice(0, 3).map((flag) => {
            const meta = TACTICAL_FLAG_META[flag]
            return (
              <span
                key={flag}
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                  meta?.critical
                    ? "bg-red-500/15 text-red-700 dark:text-red-300"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {meta?.label ?? flag}
              </span>
            )
          })}
          {incident.tacticalFlags.length > 3 && (
            <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
              +{incident.tacticalFlags.length - 3} more
            </span>
          )}
        </div>
      )}

      {/* Assigned Responder Footer */}
      <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Radio className="size-3 shrink-0 text-sky-500" aria-hidden />
          {assignedUnit ? (
            <span className="font-medium text-foreground/90">
              {assignedUnit.callsign} ({assignedUnit.state})
            </span>
          ) : incident.assignedResponderId ? (
            <span className="font-medium text-foreground/90">
              {incident.assignedResponderId}
            </span>
          ) : (
            <span className="text-amber-600 dark:text-amber-400">
              Unassigned — click to dispatch unit
            </span>
          )}
          {route && incident.state !== "RESOLVED" && (
            <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-1.5 py-0.2 font-mono text-[10px] font-semibold text-sky-700 dark:text-sky-300">
              <Navigation className="size-2.5" aria-hidden />
              {formatRouteBadge(route)}
            </span>
          )}
        </span>
        <span className="shrink-0 font-mono text-[10px]">
          #{incident.incidentId.slice(-6)}
        </span>
      </div>
    </button>
  )
}
