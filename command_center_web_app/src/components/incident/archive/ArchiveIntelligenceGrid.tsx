import { AlertTriangle, MapPin, Phone, Route, ShieldAlert } from "lucide-react"
import {
  CATEGORY_LABELS,
  PRIORITY_META,
  SUSPECT_META,
  TACTICAL_FLAG_META,
  type Incident,
} from "@/types"
import { computeTrailDistanceMeters } from "./archiveUtils"

interface ArchiveIntelligenceGridProps {
  incident: Incident
}

export function ArchiveIntelligenceGrid({
  incident,
}: ArchiveIntelligenceGridProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {/* Subject, Emergency Contact & Recorded GPS Movement */}
      <section
        aria-label="Subject and GPS Trail Summary"
        className="space-y-2.5 rounded-xl border border-border bg-muted/20 p-4 text-xs"
      >
        <h4 className="flex items-center gap-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          <MapPin className="size-3.5 text-sky-500" aria-hidden />
          Subject &amp; Recorded GPS Trail
        </h4>

        <div className="space-y-1">
          <p className="text-muted-foreground">
            Victim:{" "}
            <span className="font-semibold text-foreground">
              {incident.victimName}
            </span>{" "}
            ({incident.victimId})
          </p>
          <p className="text-muted-foreground">
            Phone:{" "}
            <a
              href={`tel:${incident.victimPhone}`}
              className="font-medium text-foreground underline"
            >
              {incident.victimPhone}
            </a>
          </p>
          <p className="text-muted-foreground">
            Home Address:{" "}
            <span className="text-foreground">{incident.homeAddress}</span>
          </p>
          <p className="text-muted-foreground">
            Dispatch Address:{" "}
            <span className="text-foreground">{incident.fullAddress}</span>
          </p>
        </div>

        {incident.coordinates && (
          <div className="rounded-lg border border-border bg-card p-2.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
                <Route className="size-3.5 text-amber-500" aria-hidden />
                Recorded GPS Telemetry
              </span>
              <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                Tracking Stopped
              </span>
            </div>
            <p className="mt-1 font-mono text-[11px] text-muted-foreground">
              Final Fix: {incident.coordinates.lat.toFixed(5)},{" "}
              {incident.coordinates.lng.toFixed(5)} (±
              {incident.coordinates.accuracyMeters ?? 5}m)
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
              Breadcrumbs: {incident.locationHistory?.length ?? 1} fix(es) ·{" "}
              {computeTrailDistanceMeters(incident)}m displacement
            </p>
          </div>
        )}

        {incident.emergencyContact && (
          <div className="rounded-lg border border-border bg-card p-2.5">
            <p className="text-[11px] font-semibold text-foreground">
              Emergency Contact ({incident.emergencyContact.relationship})
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Phone className="size-3" aria-hidden />
              <span>{incident.emergencyContact.name}:</span>
              <a
                href={`tel:${incident.emergencyContact.phone}`}
                className="font-medium text-foreground underline"
              >
                {incident.emergencyContact.phone}
              </a>
            </p>
          </div>
        )}
      </section>

      {/* Decoded Covert Menu & Tactical Flags */}
      <section
        aria-label="Decoded Covert Triggers and Notes"
        className="space-y-3 rounded-xl border border-border bg-muted/20 p-4 text-xs"
      >
        <h4 className="flex items-center gap-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          <ShieldAlert className="size-3.5 text-red-500" aria-hidden />
          Decoded Covert Menu &amp; Tactical Flags
        </h4>

        <div className="rounded-lg border border-border bg-card p-2.5 text-[11px]">
          <p className="text-muted-foreground">
            Pizza Trigger:{" "}
            <code className="font-mono font-semibold text-foreground">
              {CATEGORY_LABELS[incident.incidentCategory].pizzaCode}
            </code>{" "}
            · Size:{" "}
            <code className="font-mono font-semibold text-foreground">
              {PRIORITY_META[incident.priorityLevel].sizeCode}
            </code>{" "}
            · Crust:{" "}
            <code className="font-mono font-semibold text-foreground">
              {SUSPECT_META[incident.suspectStatus]?.crustCode}
            </code>
          </p>
        </div>

        {incident.tacticalFlags.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No add-on tactical flags recorded.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {incident.tacticalFlags.map((flag) => {
              const meta = TACTICAL_FLAG_META[flag]
              return (
                <li
                  key={flag}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/80 bg-card px-2.5 py-1.5"
                >
                  <span className="font-medium text-foreground">
                    {meta?.label ?? flag}
                  </span>
                  {meta?.covertSource && (
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {meta.covertSource}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        {incident.unrecognized.length > 0 && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              <AlertTriangle className="size-3.5" aria-hidden />
              Unrecognized Menu Codes:
            </p>
            <div className="mt-1 flex flex-wrap gap-1">
              {incident.unrecognized.map((code) => (
                <code
                  key={code}
                  className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px]"
                >
                  {code}
                </code>
              ))}
            </div>
          </div>
        )}

        {incident.declinedResponderIds.length > 0 && (
          <p className="text-[11px] text-muted-foreground">
            Declined Units:{" "}
            <span className="font-mono text-foreground">
              {incident.declinedResponderIds.join(", ")}
            </span>
          </p>
        )}
      </section>
    </div>
  )
}
