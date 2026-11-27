import { Navigation, Radio, UserCheck } from "lucide-react"
import {
  formatRouteDistance,
  formatRouteEta,
  type DrivingRoute,
} from "@/services/routing"
import type { Incident } from "@/types"
import type { ResponderDistanceItem } from "./types"

interface ResponderDispatchSectionProps {
  incident: Incident
  respondersWithDistance: ResponderDistanceItem[]
  route?: DrivingRoute
  traversedTrail?: [number, number][]
  submitting: boolean
  onFrameRouteOnMap?: (incidentId: string) => void
  onManualAssign: (incidentId: string, responderId: string) => Promise<void>
}

export function ResponderDispatchSection({
  incident,
  respondersWithDistance,
  route,
  traversedTrail,
  submitting,
  onFrameRouteOnMap,
  onManualAssign,
}: ResponderDispatchSectionProps) {
  return (
    <section aria-label="Manual Responder Dispatch">
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
        <Radio className="size-4 text-sky-500" aria-hidden />
        Responder Dispatch Assignment
      </h3>

      {/* Active Responder Navigation Route Telemetry Card */}
      {incident.assignedResponderId && incident.state !== "RESOLVED" && (
        <div className="mb-3 rounded-xl border border-sky-500/40 bg-sky-500/10 p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-sky-700 dark:text-sky-300">
              <Navigation className="size-3.5" aria-hidden />
              <span>Active Responder Navigation Path</span>
            </div>
            {onFrameRouteOnMap && (
              <button
                type="button"
                onClick={() => onFrameRouteOnMap(incident.incidentId)}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-opacity hover:opacity-90"
              >
                <Navigation className="size-3" aria-hidden />
                <span>Frame Route on Map</span>
              </button>
            )}
          </div>
          {route ? (
            <div className="mt-2 grid grid-cols-3 gap-2 rounded-lg border border-border/70 bg-card/90 p-2 text-[11px]">
              <div>
                <p className="text-[10px] text-muted-foreground">
                  Road Distance
                </p>
                <p className="font-mono font-bold text-foreground">
                  {formatRouteDistance(route.distanceMeters)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground">
                  Estimated ETA
                </p>
                <p className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {formatRouteEta(route.durationSeconds)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground">Path Mode</p>
                <p className="font-medium text-foreground">
                  {route.straight ? "Direct Vector" : "OSRM Shortest Road"}
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-1.5 text-[11px] text-muted-foreground">
              Calculating shortest OSRM driving route from unit to incident
              coordinates…
            </p>
          )}
          {traversedTrail && traversedTrail.length >= 2 && (
            <p className="mt-1.5 font-mono text-[10px] text-emerald-700 dark:text-emerald-300">
              Live responder breadcrumb trail active ({traversedTrail.length}{" "}
              GPS waypoints recorded)
            </p>
          )}
        </div>
      )}

      <p className="mb-3 text-xs text-muted-foreground">
        Units sorted by Haversine distance from incident coordinates. Click to
        dispatch or reassign immediately (`POST /api/v1/dispatch/incidents/
        {incident.incidentId}/assign`).
      </p>
      <ul className="space-y-2">
        {respondersWithDistance.map(({ unit, distanceKm }) => {
          const isAssignedHere =
            incident.assignedResponderId === unit.responderId
          // A unit holding a different incident is on another call.
          const onAnotherCall =
            !isAssignedHere &&
            (unit.state === "RESERVED" || unit.state === "BUSY") &&
            !!unit.assignedIncidentId &&
            unit.assignedIncidentId !== incident.incidentId
          // The command center refuses these (HTTP 409), so do not offer them (#42, #46).
          const notAssignable =
            !isAssignedHere &&
            (unit.state === "UNAVAILABLE" ||
              unit.state === "OFF_DUTY" ||
              onAnotherCall)
          return (
            <li
              key={unit.responderId}
              data-testid="dispatch-unit"
              data-responder-id={unit.responderId}
              className={`flex items-center justify-between rounded-xl border p-2.5 text-xs ${
                isAssignedHere
                  ? "border-sky-500/50 bg-sky-500/10"
                  : "border-border bg-muted/30"
              }`}
            >
              <div>
                <p className="font-semibold text-foreground">
                  {unit.callsign}{" "}
                  <span className="font-normal text-muted-foreground">
                    ({unit.responderId})
                  </span>
                </p>
                <p className="text-[11px] text-muted-foreground">
                  State:{" "}
                  <span className="font-medium text-foreground">
                    {unit.state}
                  </span>
                  {distanceKm !== null && ` · ${distanceKm.toFixed(2)} km away`}
                </p>
              </div>
              <button
                type="button"
                disabled={submitting || isAssignedHere || notAssignable}
                title={
                  unit.state === "UNAVAILABLE"
                    ? `Unavailable: ${unit.unavailableReason ?? "mid-call issue"}`
                    : unit.state === "OFF_DUTY"
                      ? "Off duty"
                      : onAnotherCall
                        ? `On another call (${unit.assignedIncidentId})`
                        : undefined
                }
                onClick={() =>
                  void onManualAssign(incident.incidentId, unit.responderId)
                }
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  isAssignedHere
                    ? "cursor-default bg-sky-500/20 text-sky-400"
                    : notAssignable
                      ? "cursor-not-allowed bg-muted text-muted-foreground"
                      : "bg-primary text-primary-foreground hover:opacity-90"
                }`}
              >
                <UserCheck className="size-3.5" aria-hidden />
                {isAssignedHere
                  ? "Assigned"
                  : unit.state === "UNAVAILABLE"
                    ? "Unavailable"
                    : unit.state === "OFF_DUTY"
                      ? "Off Duty"
                      : onAnotherCall
                        ? "On Call"
                        : "Assign Unit"}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
