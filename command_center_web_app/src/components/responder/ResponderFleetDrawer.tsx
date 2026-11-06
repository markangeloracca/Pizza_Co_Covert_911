import { AnimatePresence, motion } from "framer-motion"
import { useMemo } from "react"
import {
  computeResponderStateCounts,
  FleetDrawerHeader,
  FleetSummaryStrip,
  RecentDispatchLogSection,
  ResponderUnitCard,
  sortRespondersByState,
  type ResponderFleetDrawerProps,
} from "@/components/responder/fleet"

export type { ResponderFleetDrawerProps }

export function ResponderFleetDrawer({
  open,
  onClose,
  responders,
  assignments,
  incidents,
  onFocusResponder,
  onOpenIncident,
}: ResponderFleetDrawerProps) {
  const sortedResponders = useMemo(
    () => sortRespondersByState(responders),
    [responders]
  )

  const counts = useMemo(
    () => computeResponderStateCounts(responders),
    [responders]
  )

  const incidentById = useMemo(
    () => new Map(incidents.map((inc) => [inc.incidentId, inc])),
    [incidents]
  )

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
            <FleetDrawerHeader onClose={onClose} />

            <FleetSummaryStrip counts={counts} />

            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
              <section className="space-y-2.5">
                <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Field Units ({sortedResponders.length})
                </h3>
                <div className="space-y-2">
                  {sortedResponders.map((unit) => (
                    <ResponderUnitCard
                      key={unit.responderId}
                      unit={unit}
                      linkedIncident={
                        unit.assignedIncidentId
                          ? incidentById.get(unit.assignedIncidentId)
                          : undefined
                      }
                      onFocusResponder={onFocusResponder}
                      onOpenIncident={onOpenIncident}
                    />
                  ))}
                </div>
              </section>

              <RecentDispatchLogSection
                assignments={assignments}
                onOpenIncident={onOpenIncident}
              />
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}
