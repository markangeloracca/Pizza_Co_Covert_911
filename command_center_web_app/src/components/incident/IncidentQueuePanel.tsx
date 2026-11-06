import { AnimatePresence, motion } from "framer-motion"
import { useMemo } from "react"
import { CategoryIcon } from "@/components/incident/CategoryIcon"
import {
  IncidentCardRow,
  QueueEmptyState,
  QueueFilterNav,
  QueueHeader,
  QueueSearchCombobox,
  useQueueKeyboardNav,
  type IncidentQueuePanelProps,
  type QueueFilterMode,
} from "@/components/incident/queue"

export { CategoryIcon, type IncidentQueuePanelProps, type QueueFilterMode }

export function IncidentQueuePanel(props: IncidentQueuePanelProps) {
  const {
    incidents,
    responders,
    routesByIncidentId,
    query,
    onQueryChange,
    filterMode,
    onFilterModeChange,
    categoryFilter,
    onCategoryFilterChange,
    highlightedId,
    onHighlight,
    onSelect,
    inputRef,
    onCollapse,
    panelId,
    needsReviewCount,
    p1Count,
  } = props

  const responderById = useMemo(
    () => new Map(responders.map((r) => [r.responderId, r])),
    [responders]
  )

  const {
    listRef,
    activeIndex,
    setActiveIndex,
    listId,
    statusId,
    activeDescendant,
    onInputKeyDown,
  } = useQueueKeyboardNav({
    incidents,
    query,
    onQueryChange,
    onHighlight,
    onSelect,
  })

  return (
    <section
      id={panelId}
      aria-label="Decoded Emergency Incidents Queue"
      className="pointer-events-auto flex max-h-[62dvh] w-full flex-col overflow-hidden rounded-2xl border border-border bg-card/95 shadow-[0_1px_2px_0_rgb(0_0_0/0.05),0_8px_24px_-6px_rgb(0_0_0/0.18)] backdrop-blur-md md:max-h-[calc(100dvh-2rem)] md:w-[420px]"
    >
      <QueueHeader
        panelId={panelId}
        p1Count={p1Count}
        onCollapse={onCollapse}
      />

      <QueueSearchCombobox
        inputRef={inputRef}
        query={query}
        onQueryChange={(val) => {
          onQueryChange(val)
          setActiveIndex(-1)
        }}
        onInputKeyDown={onInputKeyDown}
        hasIncidents={incidents.length > 0}
        listId={listId}
        statusId={statusId}
        activeDescendant={activeDescendant}
      />

      <QueueFilterNav
        filterMode={filterMode}
        onFilterModeChange={onFilterModeChange}
        categoryFilter={categoryFilter}
        onCategoryFilterChange={onCategoryFilterChange}
        needsReviewCount={needsReviewCount}
      />

      {/* Incident List */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <p id={statusId} className="sr-only" aria-live="polite">
          {`${incidents.length} incident${incidents.length === 1 ? "" : "s"} shown`}
        </p>

        {incidents.length === 0 ? (
          <QueueEmptyState
            onResetFilters={() => {
              onQueryChange("")
              onFilterModeChange("ALL_ACTIVE")
              onCategoryFilterChange(null)
            }}
          />
        ) : (
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label="Decoded emergency incidents"
            className="space-y-1.5 p-2.5"
          >
            <AnimatePresence initial={false}>
              {incidents.map((inc, i) => {
                const isHighlighted =
                  i === activeIndex || highlightedId === inc.incidentId
                const assignedUnit = inc.assignedResponderId
                  ? responderById.get(inc.assignedResponderId)
                  : undefined
                const isDuress =
                  inc.latestReportStatus === "COERCION_DURESS_ESCALATION" ||
                  inc.tacticalFlags.includes("COERCION_DURESS_ALERT")

                return (
                  <motion.li
                    key={inc.incidentId}
                    id={`${listId}-${inc.incidentId}`}
                    role="option"
                    aria-selected={isHighlighted}
                    data-incident-row
                    initial={{ opacity: 0, y: 6 }}
                    animate={{
                      opacity: 1,
                      y: 0,
                      transition: {
                        delay: Math.min(i, 8) * 0.02,
                        duration: 0.16,
                      },
                    }}
                    exit={{ opacity: 0, transition: { duration: 0.1 } }}
                  >
                    <IncidentCardRow
                      incident={inc}
                      responders={responders}
                      assignedUnit={assignedUnit}
                      route={routesByIncidentId?.[inc.incidentId]}
                      active={isHighlighted}
                      isDuress={isDuress}
                      onSelect={() => onSelect(inc.incidentId)}
                      onHover={(on) =>
                        onHighlight(on ? inc.incidentId : null)
                      }
                    />
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>
    </section>
  )
}
