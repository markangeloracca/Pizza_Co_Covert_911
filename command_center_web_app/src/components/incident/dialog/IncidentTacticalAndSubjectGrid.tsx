import { MapPin, Phone, ShieldAlert } from "lucide-react"
import { TACTICAL_FLAG_META, type Incident } from "@/types"

interface IncidentTacticalAndSubjectGridProps {
  incident: Incident
}

export function IncidentTacticalAndSubjectGrid({
  incident,
}: IncidentTacticalAndSubjectGridProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <section
        aria-label="Decoded Tactical Flags"
        className="rounded-xl border border-border bg-muted/30 p-4"
      >
        <h3 className="mb-2.5 flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          <ShieldAlert className="size-3.5 text-red-500" aria-hidden />
          Decoded Tactical Flags ({incident.tacticalFlags.length})
        </h3>
        {incident.tacticalFlags.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No additional add-on tactical flags reported.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {incident.tacticalFlags.map((flag) => {
              const meta = TACTICAL_FLAG_META[flag]
              return (
                <li
                  key={flag}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/80 bg-card px-3 py-1.5 text-xs"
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
      </section>

      <section
        aria-label="Victim & Emergency Contact"
        className="space-y-2.5 rounded-xl border border-border bg-muted/30 p-4 text-xs"
      >
        <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          <MapPin className="size-3.5 text-sky-500" aria-hidden />
          Subject &amp; Location Intelligence
        </h3>
        <div className="space-y-1">
          <p className="text-muted-foreground">
            Victim Phone:{" "}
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
          {incident.coordinates && (
            <div className="mt-1 space-y-1">
              <p className="font-mono text-[11px] text-muted-foreground">
                GPS: {incident.coordinates.lat.toFixed(5)},{" "}
                {incident.coordinates.lng.toFixed(5)} (±
                {incident.coordinates.accuracyMeters ?? 5}m)
              </p>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                {incident.state !== "RESOLVED" ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-300">
                    <span
                      className="size-1.5 animate-pulse rounded-full bg-emerald-500"
                      aria-hidden
                    />
                    LIVE GPS TRACKING ACTIVE
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                    GPS TRACKING STOPPED (RESOLVED)
                  </span>
                )}
                {incident.coordinates.capturedAt && (
                  <span className="font-mono text-[10px] text-muted-foreground">
                    Fix:{" "}
                    {new Date(
                      incident.coordinates.capturedAt
                    ).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </span>
                )}
                {incident.locationHistory &&
                  incident.locationHistory.length > 0 && (
                    <span className="font-mono text-[10px] text-muted-foreground">
                      · {incident.locationHistory.length} trail pts
                    </span>
                  )}
              </div>
            </div>
          )}
        </div>

        {incident.emergencyContact && (
          <div className="mt-2 rounded-lg border border-border bg-card p-2.5">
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

        {incident.covertNotesHistory.length > 0 && (
          <div className="mt-2 space-y-1">
            <p className="text-[11px] font-semibold text-muted-foreground">
              Delivery / Situation Notes History:
            </p>
            {incident.covertNotesHistory.map((note, idx) => (
              <p
                key={idx}
                className="rounded-md bg-card px-2.5 py-1.5 text-xs italic text-foreground/90 ring-1 ring-border"
              >
                “{note}”
              </p>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
