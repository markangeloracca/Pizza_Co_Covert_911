import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Radio,
  MapPin,
  Shield,
  Clock,
  CheckCircle2,
  Navigation,
  ExternalLink,
} from "lucide-react";
import type {
  DispatchAssignment,
  Incident,
  ResponderState,
  ResponderUnit,
} from "@/types";

interface ResponderFleetDrawerProps {
  open: boolean;
  onClose: () => void;
  responders: ResponderUnit[];
  assignments: DispatchAssignment[];
  incidents: Incident[];
  onFocusResponder: (responder: ResponderUnit) => void;
  onOpenIncident: (incidentId: string) => void;
}

const STATE_ORDER: Record<ResponderState, number> = {
  AVAILABLE: 0,
  RESERVED: 1,
  BUSY: 2,
  OFF_DUTY: 3,
};

const RESPONDER_STATE_CONFIG: Record<
  ResponderState,
  { label: string; color: string }
> = {
  AVAILABLE: { label: "Available", color: "#10b981" },
  RESERVED: { label: "Reserved", color: "#f59e0b" },
  BUSY: { label: "Busy / On Call", color: "#ef4444" },
  OFF_DUTY: { label: "Off Duty", color: "#64748b" },
};

export function ResponderFleetDrawer({
  open,
  onClose,
  responders,
  assignments,
  incidents,
  onFocusResponder,
  onOpenIncident,
}: ResponderFleetDrawerProps) {
  const sortedResponders = [...responders].sort((a, b) => {
    const orderDiff = STATE_ORDER[a.state] - STATE_ORDER[b.state];
    if (orderDiff !== 0) return orderDiff;
    return a.responderId.localeCompare(b.responderId);
  });

  const counts = responders.reduce(
    (acc, r) => {
      acc[r.state] = (acc[r.state] ?? 0) + 1;
      return acc;
    },
    { AVAILABLE: 0, RESERVED: 0, BUSY: 0, OFF_DUTY: 0 } as Record<
      ResponderState,
      number
    >
  );

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="fleet-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 z-30 bg-black/30 backdrop-blur-[2px]"
          />

          <motion.aside
            key="fleet-drawer"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
            className="fixed top-0 right-0 bottom-0 z-40 flex w-full max-w-md flex-col border-l border-border bg-card/95 shadow-2xl backdrop-blur-xl"
            aria-label="Responder Fleet Telemetry Drawer"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex size-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  <Radio className="size-4.5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold tracking-tight text-foreground">
                    Calgary Responder Fleet
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Live unit telemetry, availability & dispatch history
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                aria-label="Close Responder Fleet drawer"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Fleet summary strip */}
            <div className="grid grid-cols-4 gap-2 border-b border-border bg-muted/30 px-5 py-3">
              {(
                ["AVAILABLE", "RESERVED", "BUSY", "OFF_DUTY"] as ResponderState[]
              ).map((state) => {
                const cfg = RESPONDER_STATE_CONFIG[state];
                return (
                  <div
                    key={state}
                    className="rounded-lg border border-border/80 bg-background/80 px-2.5 py-2 text-center"
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: cfg.color }}
                      />
                      <span className="text-sm font-bold text-foreground">
                        {counts[state]}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10px] font-medium text-muted-foreground">
                      {cfg.label}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
              {/* Active Fleet List */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Field Units ({sortedResponders.length})
                </h3>
                <div className="space-y-2">
                  {sortedResponders.map((unit) => {
                    const stateCfg = RESPONDER_STATE_CONFIG[unit.state];
                    const linkedIncident = unit.assignedIncidentId
                      ? incidents.find(
                          (inc) => inc.incidentId === unit.assignedIncidentId
                        )
                      : undefined;

                    return (
                      <div
                        key={unit.responderId}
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
                                {unit.lat.toFixed(4)}°N,{" "}
                                {Math.abs(unit.lng).toFixed(4)}°W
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

                        {unit.assignedIncidentId && (
                          <div className="mt-2.5 flex items-center justify-between rounded-lg border border-primary/25 bg-primary/8 px-2.5 py-1.5 text-xs">
                            <div className="flex items-center gap-1.5 truncate">
                              <Shield className="size-3.5 shrink-0 text-primary" />
                              <span className="truncate font-medium text-foreground">
                                Assigned:{" "}
                                <span className="font-mono">
                                  {unit.assignedIncidentId}
                                </span>
                                {linkedIncident
                                  ? ` · ${linkedIncident.victimName}`
                                  : ""}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenIncident(unit.assignedIncidentId!)
                              }
                              className="inline-flex shrink-0 items-center gap-1 font-semibold text-primary hover:underline"
                            >
                              Inspect
                              <ExternalLink className="size-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Recent Dispatch Assignments */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Recent Dispatch Log ({assignments.length})
                </h3>
                {assignments.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                    No dispatch assignments recorded yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {assignments.slice(0, 12).map((assignment) => (
                      <div
                        key={assignment.assignmentId}
                        className="flex items-start justify-between gap-3 rounded-xl border border-border/80 bg-background/50 px-3 py-2.5 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 font-semibold text-foreground">
                            <CheckCircle2 className="size-3.5 text-emerald-500" />
                            <span className="font-mono">
                              {assignment.responderId}
                            </span>
                            <span className="text-muted-foreground">→</span>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenIncident(assignment.incidentId)
                              }
                              className="font-mono text-primary hover:underline"
                            >
                              {assignment.incidentId}
                            </button>
                          </div>
                          <p className="text-[11px] text-muted-foreground">
                            Status:{" "}
                            <span className="font-mono font-semibold text-foreground/80">
                              {assignment.status}
                            </span>
                            {assignment.distanceKm !== null
                              ? ` · ${assignment.distanceKm.toFixed(1)} km`
                              : ""}
                            {assignment.reason ? ` · ${assignment.reason}` : ""}
                          </p>
                        </div>
                        <span className="flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
                          <Clock className="size-3" />
                          {new Date(assignment.assignedAt).toLocaleTimeString(
                            [],
                            {
                              hour: "2-digit",
                              minute: "2-digit",
                            }
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
