import { ExternalLink, MapPin, Navigation, Shield } from "lucide-react"
import type { Incident, ResponderUnit } from "@/types"
import { RESPONDER_STATE_CONFIG } from "./types"

interface ResponderUnitCardProps {
  unit: ResponderUnit
  linkedIncident?: Incident
  onFocusResponder: (unit: ResponderUnit) => void
  onOpenIncident: (incidentId: string) => void
}

export function ResponderUnitCard({
  unit,
  linkedIncident,
  onFocusResponder,
  onOpenIncident,
}: ResponderUnitCardProps) {
  const stateCfg = RESPONDER_STATE_CONFIG[unit.state]

  return (
    <div
      data-testid="fleet-unit"
      data-responder-id={unit.responderId}
      data-state={unit.state}
      className="rounded-xl border border-border bg-background/70 p-3 transition-colors hover:border-primary/40"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: stateCfg.color }}
            />
            <span className="font-mono text-xs font-bold text-foreground">
              {unit.responderId}
            </span>
            <span
              className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
              style={{
                backgroundColor: `${stateCfg.color}20`,
                color: stateCfg.color,
              }}
            >
              {stateCfg.label}
            </span>
          </div>
          <p className="mt-1 text-xs font-medium text-foreground/90">
            {unit.callsign}
          </p>
          {unit.lat !== null && unit.lng !== null && (
            <p className="mt-0.5 flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
              <MapPin className="size-3 shrink-0" />
              {unit.lat.toFixed(4)}°N, {Math.abs(unit.lng).toFixed(4)}°W
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => onFocusResponder(unit)}
          disabled={unit.lat === null || unit.lng === null}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-primary/10 hover:text-primary disabled:opacity-40"
          title="Pan map to unit"
        >
          <Navigation className="size-3" />
          Locate
        </button>
      </div>

      {unit.state === "UNAVAILABLE" && (
        <div
          data-testid="fleet-unit-unavailable"
          className="mt-2.5 rounded-lg border border-purple-500/30 bg-purple-500/10 px-2.5 py-1.5 text-xs text-foreground"
        >
          <p className="font-semibold">
            Unavailable: {unit.unavailableReason ?? "mid-call issue"}
          </p>
          {unit.unavailableUntil && (
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Do not assign · clears by{" "}
              {new Date(unit.unavailableUntil).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}{" "}
              or when the responder reports ready
            </p>
          )}
        </div>
      )}

      {unit.assignedIncidentId && (
        <div className="mt-2.5 flex items-center justify-between rounded-lg border border-primary/25 bg-primary/8 px-2.5 py-1.5 text-xs">
          <div className="flex items-center gap-1.5 truncate">
            <Shield className="size-3.5 shrink-0 text-primary" />
            <span className="truncate font-medium text-foreground">
              Assigned:{" "}
              <span className="font-mono">{unit.assignedIncidentId}</span>
              {linkedIncident ? ` · ${linkedIncident.victimName}` : ""}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onOpenIncident(unit.assignedIncidentId!)}
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-primary hover:underline"
          >
            Inspect
            <ExternalLink className="size-3" />
          </button>
        </div>
      )}
    </div>
  )
}
