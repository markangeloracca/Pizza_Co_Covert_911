import { AnimatePresence } from "framer-motion"
import { useCallback, useId, useMemo, useRef, useState } from "react"
import { toast, Toaster } from "sonner"
import { IncidentArchiveDialog } from "@/components/incident/IncidentArchiveDialog"
import { IncidentDialog } from "@/components/incident/IncidentDialog"
import { IncidentQueuePanel } from "@/components/incident/IncidentQueuePanel"
import { DispatchMap } from "@/components/map/DispatchMap"
import { ResponderFleetDrawer } from "@/components/responder/ResponderFleetDrawer"
import { features } from "@/config/features"
import { useResponderRoutes } from "@/hooks/useResponderRoutes"
import { useThemeMode } from "@/hooks/useThemeMode"
import { getStoredOperatorSession } from "@/services/auth"
import type { Incident, OperatorSession, ResponderUnit } from "@/types"
import {
  useDashboardShortcuts,
  useDispatchActions,
  useDispatchData,
  useIncidentFocus,
  useIncidentQueue,
} from "./hooks"
import {
  CollapsedQueuePill,
  NavigationRail,
  OperatorLoginDialog,
  StatusBar,
} from "./layout"
import { countAvailableResponders, describeIncidentChange } from "./model"

/**
 * The dispatcher's screen: a full-bleed map with the incident queue, status bar and navigation
 * rail around it, plus the fleet drawer and the incident, archive and login dialogs.
 *
 * This component only wires things together. Data lives in `useDispatchData`, dispatcher actions in
 * `useDispatchActions`, queue filtering in `useIncidentQueue`, and the pieces of UI in `./layout`.
 */
export function CommandCenterDashboard() {
  const { theme, toggleTheme } = useThemeMode()
  const [operator, setOperator] = useState<OperatorSession>(getStoredOperatorSession)

  // Which panels are open
  const [panelOpen, setPanelOpen] = useState(true)
  const [fleetDrawerOpen, setFleetDrawerOpen] = useState(false)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const queuePanelId = useId()
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  const focus = useIncidentFocus()
  const { setHighlightedId, spotlightIncident, selectIncident, focusResponder } = focus

  const announceIncidentChange = useCallback(
    (existing: Incident | undefined, incoming: Incident) => {
      const notice = describeIncidentChange(existing, incoming)
      if (!notice) return
      toast[notice.tone](notice.title, { description: notice.description })
      setHighlightedId(incoming.incidentId)
    },
    [setHighlightedId]
  )

  const data = useDispatchData({ onIncidentPushed: announceIncidentChange })
  const { incidents, responders, assignments, refresh } = data

  const actions = useDispatchActions({
    store: data,
    operatorUsername: operator.username,
    spotlightIncident,
  })
  const queue = useIncidentQueue(incidents)
  const { showAllResolved } = queue
  const { routesByIncidentId, responderTrailsByIncidentId } = useResponderRoutes(
    incidents,
    responders
  )

  const availableRespondersCount = useMemo(() => countAvailableResponders(responders), [responders])
  const selectedIncident = useMemo(
    () => incidents.find((inc) => inc.incidentId === focus.selectedIncidentId) ?? null,
    [incidents, focus.selectedIncidentId]
  )

  useDashboardShortcuts({
    onSearch: () => {
      setPanelOpen(true)
      requestAnimationFrame(() => searchInputRef.current?.focus())
    },
    onToggleArchive: () => setArchiveOpen((v) => !v),
  })

  const handleFocusResponder = useCallback(
    (responder: ResponderUnit) => {
      focusResponder(responder)
      setFleetDrawerOpen(false)
    },
    [focusResponder]
  )

  const handleOpenIncidentFromFleet = useCallback(
    (incidentId: string) => {
      setFleetDrawerOpen(false)
      selectIncident(incidentId)
    },
    [selectIncident]
  )

  const handleLocateArchivedIncident = useCallback(
    (incident: Incident) => {
      setArchiveOpen(false)
      showAllResolved()
      spotlightIncident(incident.incidentId)
      toast.info(`Located archived incident ${incident.incidentId}`, {
        description: `${incident.victimName} · ${incident.fullAddress}`,
      })
    },
    [showAllResolved, spotlightIncident]
  )

  const handleAuthenticated = useCallback(
    (session: OperatorSession) => {
      setOperator(session)
      setAuthModalOpen(false)
      void refresh()
    },
    [refresh]
  )

  const openOperatorLogin = () => setAuthModalOpen(true)

  return (
    <div className="flex h-dvh w-screen overflow-hidden bg-background text-foreground select-none">
      <Toaster position="bottom-right" richColors closeButton />

      <NavigationRail
        queue={{
          open: panelOpen,
          onToggle: () => setPanelOpen((v) => !v),
          panelId: queuePanelId,
          needsReviewCount: queue.counts.needsReview,
        }}
        fleet={{
          open: fleetDrawerOpen,
          onToggle: () => setFleetDrawerOpen((v) => !v),
          availableCount: availableRespondersCount,
        }}
        archive={{
          open: archiveOpen,
          onToggle: () => setArchiveOpen((v) => !v),
          archivedCount: queue.counts.archived,
        }}
        onSimulate={
          features.simulateCovertOrder
            ? () => void actions.simulateCovertDistress()
            : undefined
        }
        sync={{ syncing: data.syncing, onSync: () => void refresh() }}
        theme={{ mode: theme, onToggle: toggleTheme }}
        operator={operator}
        onOpenOperatorLogin={openOperatorLogin}
      />

      <main className="relative flex-1 overflow-hidden">
        <DispatchMap
          incidents={queue.visibleIncidents}
          responders={responders}
          routesByIncidentId={routesByIncidentId}
          responderTrailsByIncidentId={responderTrailsByIncidentId}
          highlightedIncidentId={focus.highlightedId}
          focusedIncidentId={focus.focusedIncidentId}
          focusedResponderId={focus.focusedResponderId}
          theme={theme}
          onSelectIncident={selectIncident}
          onHighlightIncident={setHighlightedId}
          panelOpen={panelOpen}
        />

        <AnimatePresence mode="wait">
          {panelOpen ? (
            <IncidentQueuePanel
              key="queue-open"
              panelId={queuePanelId}
              incidents={queue.visibleIncidents}
              responders={responders}
              routesByIncidentId={routesByIncidentId}
              query={queue.query}
              onQueryChange={queue.setQuery}
              filterMode={queue.filterMode}
              onFilterModeChange={queue.setFilterMode}
              categoryFilter={queue.categoryFilter}
              onCategoryFilterChange={queue.setCategoryFilter}
              highlightedId={focus.highlightedId}
              onHighlight={setHighlightedId}
              onSelect={selectIncident}
              inputRef={searchInputRef}
              onCollapse={() => setPanelOpen(false)}
              needsReviewCount={queue.counts.needsReview}
              p1Count={queue.counts.p1Critical}
            />
          ) : (
            <CollapsedQueuePill
              key="queue-collapsed"
              panelId={queuePanelId}
              incidentCount={queue.visibleIncidents.length}
              p1Count={queue.counts.p1Critical}
              onExpand={() => setPanelOpen(true)}
            />
          )}
        </AnimatePresence>

        <StatusBar
          socketConnected={data.socketConnected}
          liveBackend={data.liveBackend}
          availableUnits={availableRespondersCount}
          totalUnits={responders.length}
          onOpenFleet={() => setFleetDrawerOpen(true)}
          operator={operator}
          onOpenOperatorLogin={openOperatorLogin}
        />
      </main>

      <ResponderFleetDrawer
        open={fleetDrawerOpen}
        onClose={() => setFleetDrawerOpen(false)}
        responders={responders}
        assignments={assignments}
        incidents={incidents}
        onFocusResponder={handleFocusResponder}
        onOpenIncident={handleOpenIncidentFromFleet}
      />

      <IncidentDialog
        incident={selectedIncident}
        responders={responders}
        assignments={assignments}
        route={selectedIncident ? routesByIncidentId[selectedIncident.incidentId] : undefined}
        traversedTrail={
          selectedIncident ? responderTrailsByIncidentId[selectedIncident.incidentId] : undefined
        }
        onFrameRouteOnMap={focus.frameRouteOnMap}
        onClose={focus.closeIncident}
        onManualAssign={actions.manualAssign}
        onTriageOverride={actions.triageOverride}
        onActivateAndAssignResponder={actions.activateAndAssignResponder}
      />

      <IncidentArchiveDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        incidents={incidents}
        responders={responders}
        assignments={assignments}
        onLocateIncidentOnMap={handleLocateArchivedIncident}
        onAppendAfterActionNote={actions.appendAfterActionNote}
        onSeedSampleArchivedIncidents={actions.seedSampleArchive}
      />

      <OperatorLoginDialog
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        initialUsername={operator.username}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  )
}
