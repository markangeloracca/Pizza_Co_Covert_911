import { AnimatePresence, motion } from "framer-motion"
import {
  Activity,
  Archive,
  KeyRound,
  Moon,
  PanelLeftOpen,
  PlusCircle,
  Radio,
  RefreshCw,
  ShieldAlert,
  Siren,
  Sun,
  UserCheck,
  Wifi,
  WifiOff,
  X,
} from "lucide-react"
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react"
import { toast, Toaster } from "sonner"
import { IncidentArchiveDialog } from "@/components/incident/IncidentArchiveDialog"
import { IncidentDialog } from "@/components/incident/IncidentDialog"
import {
  IncidentQueuePanel,
  type QueueFilterMode,
} from "@/components/incident/IncidentQueuePanel"
import { DispatchMap } from "@/components/map/DispatchMap"
import { ResponderFleetDrawer } from "@/components/responder/ResponderFleetDrawer"
import { useCommandCenterSocket } from "@/hooks/useCommandCenterSocket"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { useResponderRoutes } from "@/hooks/useResponderRoutes"
import { useThemeMode } from "@/hooks/useThemeMode"
import {
  dispatchApi,
  haversineDistanceKm,
  RequestRefusedError,
} from "@/services/api"
import {
  getStoredOperatorSession,
  loginDispatcherWithKeycloak,
  PROVISIONED_DISPATCHERS,
} from "@/services/auth"
import {
  CATEGORY_LABELS,
  type DispatchAssignment,
  type Incident,
  type IncidentCategory,
  type IncidentLocationUpdatedEvent,
  type OperatorSession,
  type ResponderUnit,
  type TriageOverrideRequest,
} from "@/types"

const PRIORITY_RANK: Record<Incident["priorityLevel"], number> = {
  PRIORITY_1_CRITICAL_IMMEDIATE: 0,
  PRIORITY_2_URGENT: 1,
  PRIORITY_3_LOW: 2,
}

export function CommandCenterDashboard() {
  const { theme, toggleTheme } = useThemeMode()
  const [operator, setOperator] = useState<OperatorSession>(() =>
    getStoredOperatorSession()
  )
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [selectedPresetUser, setSelectedPresetUser] = useState<string>(
    operator.username
  )
  const [passwordInput, setPasswordInput] = useState<string>("CmdCenter1!2026")
  const [authLoading, setAuthLoading] = useState(false)

  const [incidents, setIncidents] = useState<Incident[]>([])
  const [responders, setResponders] = useState<ResponderUnit[]>([])
  const [assignments, setAssignments] = useState<DispatchAssignment[]>([])
  const [liveBackend, setLiveBackend] = useState(false)
  const [syncing, setSyncing] = useState(false)

  const { routesByIncidentId, responderTrailsByIncidentId } =
    useResponderRoutes(incidents, responders)

  // Spatial UI state
  const [panelOpen, setPanelOpen] = useState(true)
  const [fleetDrawerOpen, setFleetDrawerOpen] = useState(false)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [query, setQuery] = useState("")
  const debouncedQuery = useDebouncedValue(query, 160)
  const [filterMode, setFilterMode] = useState<QueueFilterMode>("ALL_ACTIVE")
  const [categoryFilter, setCategoryFilter] =
    useState<IncidentCategory | null>(null)

  const [highlightedId, setHighlightedId] = useState<string | null>(null)
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(
    null
  )
  const [focusedIncidentId, setFocusedIncidentId] = useState<string | null>(
    null
  )
  const [focusedResponderId, setFocusedResponderId] = useState<string | null>(
    null
  )

  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const incidentsRef = useRef<Incident[]>(incidents)
  incidentsRef.current = incidents
  const queuePanelId = useId()

  // Load live state from command_center_service
  const fetchTelemetry = useCallback(async (signal?: AbortSignal) => {
    setSyncing(true)
    try {
      const [incResult, respResult, assignResult] = await Promise.all([
        dispatchApi.getIncidents(signal),
        dispatchApi.getResponders(signal),
        dispatchApi.getAssignments(signal),
      ])

      if (incResult.liveBackend) {
        setIncidents(incResult.data)
        setLiveBackend(true)
      }

      if (respResult.liveBackend) {
        setResponders(respResult.data)
        setLiveBackend(true)
      }

      if (assignResult.liveBackend) {
        setAssignments(assignResult.data)
        setLiveBackend(true)
      }
    } finally {
      setSyncing(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void fetchTelemetry(controller.signal)
    return () => controller.abort()
  }, [fetchTelemetry])

  // Real-time Socket.IO event handlers
  const handleIncidentUpsert = useCallback((incoming: Incident) => {
    setLiveBackend(true)
    const existing = incidentsRef.current.find(
      (i) => i.incidentId === incoming.incidentId
    )

    if (!existing) {
      toast.error(
        `Incoming ${CATEGORY_LABELS[incoming.incidentCategory].label}`,
        {
          description: `${incoming.victimName} · ${incoming.fullAddress}`,
        }
      )
      setHighlightedId(incoming.incidentId)
    } else if (
      incoming.latestReportStatus === "COERCION_DURESS_ESCALATION" &&
      existing.latestReportStatus !== "COERCION_DURESS_ESCALATION"
    ) {
      toast.error(`DURESS PIN 9999 Escalation (${incoming.incidentId})`, {
        description: `${incoming.victimName} · Escalated to P1 Critical Immediate`,
      })
      setHighlightedId(incoming.incidentId)
    } else if (existing.state !== incoming.state) {
      toast.info(`Incident ${incoming.incidentId} → ${incoming.state}`, {
        description: `${incoming.victimName}${
          incoming.assignedResponderId
            ? ` · Unit ${incoming.assignedResponderId}`
            : ""
        }`,
      })
      setHighlightedId(incoming.incidentId)
    } else if (
      existing.assignedResponderId !== incoming.assignedResponderId &&
      incoming.assignedResponderId
    ) {
      toast.info(
        `Incident ${incoming.incidentId} assigned to Unit ${incoming.assignedResponderId}`,
        {
          description: `${incoming.victimName} · ${incoming.fullAddress}`,
        }
      )
      setHighlightedId(incoming.incidentId)
    } else if (
      existing.sourceOrderId !== incoming.sourceOrderId ||
      incoming.covertNotesHistory.length > existing.covertNotesHistory.length ||
      incoming.tacticalFlags.length > existing.tacticalFlags.length ||
      existing.priorityLevel !== incoming.priorityLevel ||
      existing.incidentCategory !== incoming.incidentCategory ||
      existing.suspectStatus !== incoming.suspectStatus
    ) {
      toast.warning(`Situation Update (${incoming.incidentId})`, {
        description: `${incoming.victimName} · ${incoming.fullAddress}`,
      })
      setHighlightedId(incoming.incidentId)
    }

    setIncidents((prev) => {
      const exists = prev.some((i) => i.incidentId === incoming.incidentId)
      if (!exists) {
        return [incoming, ...prev]
      }
      return prev.map((i) =>
        i.incidentId === incoming.incidentId ? incoming : i
      )
    })
  }, [])

  const handleResponderUpsert = useCallback((incoming: ResponderUnit) => {
    setLiveBackend(true)
    setResponders((prev) => {
      const exists = prev.some((r) => r.responderId === incoming.responderId)
      if (!exists) return [...prev, incoming]
      return prev.map((r) =>
        r.responderId === incoming.responderId ? incoming : r
      )
    })
  }, [])

  const handleAssignmentAppended = useCallback(
    (incoming: DispatchAssignment) => {
      setLiveBackend(true)
      setAssignments((prev) => [
        incoming,
        ...prev.filter((a) => a.assignmentId !== incoming.assignmentId),
      ])
    },
    []
  )

  const handleIncidentLocationUpdated = useCallback(
    (incoming: IncidentLocationUpdatedEvent) => {
      setLiveBackend(true)
      setIncidents((prev) =>
        prev.map((inc) => {
          if (inc.incidentId !== incoming.incidentId || inc.state === "RESOLVED") {
            return inc
          }
          return {
            ...inc,
            coordinates: incoming.coordinates,
            locationHistory: incoming.locationHistory,
            updatedAt: incoming.updatedAt,
          }
        })
      )
    },
    []
  )

  const { socketConnected } = useCommandCenterSocket({
    onIncidentUpsert: handleIncidentUpsert,
    onIncidentLocationUpdated: handleIncidentLocationUpdated,
    onResponderUpsert: handleResponderUpsert,
    onAssignmentAppended: handleAssignmentAppended,
  })

  // Sync latest snapshot when Socket.IO connects
  useEffect(() => {
    if (!socketConnected) return
    const controller = new AbortController()
    void fetchTelemetry(controller.signal)
    return () => controller.abort()
  }, [socketConnected, fetchTelemetry])

  // Global `/` shortcut to open & focus search bar and `a` shortcut to toggle Incident Archive
  useEffect(() => {
    const onKeyDown = (ev: globalThis.KeyboardEvent) => {
      const inEditable =
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA" ||
        document.activeElement?.tagName === "SELECT"

      if (ev.metaKey || ev.ctrlKey || ev.altKey || inEditable) return

      if (ev.key === "/") {
        ev.preventDefault()
        setPanelOpen(true)
        requestAnimationFrame(() => searchInputRef.current?.focus())
      } else if (ev.key.toLowerCase() === "a") {
        ev.preventDefault()
        setArchiveOpen((v) => !v)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  // Filtered and sorted incident queue
  const filteredIncidents = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase()

    return incidents
      .filter((inc) => {
        if (filterMode === "ALL_ACTIVE" && inc.state === "RESOLVED") {
          return false
        }
        if (filterMode === "NEEDS_REVIEW" && !inc.needsOperatorReview) {
          return false
        }
        if (
          filterMode === "P1_CRITICAL" &&
          inc.priorityLevel !== "PRIORITY_1_CRITICAL_IMMEDIATE"
        ) {
          return false
        }
        if (
          filterMode === "AWAITING" &&
          inc.state !== "AWAITING_RESPONDER" &&
          inc.state !== "NEEDS_REVIEW" &&
          inc.assignedResponderId !== null
        ) {
          return false
        }
        if (filterMode === "RESOLVED" && inc.state !== "RESOLVED") {
          return false
        }
        if (categoryFilter && inc.incidentCategory !== categoryFilter) {
          return false
        }
        if (!q) return true

        const haystack = [
          inc.incidentId,
          inc.sourceOrderId,
          inc.victimName,
          inc.victimPhone,
          inc.fullAddress,
          inc.assignedResponderId ?? "",
          CATEGORY_LABELS[inc.incidentCategory].label,
          CATEGORY_LABELS[inc.incidentCategory].pizzaCode,
          ...inc.tacticalFlags,
        ]
          .join(" ")
          .toLowerCase()

        return haystack.includes(q)
      })
      .sort((a, b) => {
        // Duress 9999 first
        const aDuress =
          a.latestReportStatus === "COERCION_DURESS_ESCALATION" ||
          a.tacticalFlags.includes("COERCION_DURESS_ALERT")
        const bDuress =
          b.latestReportStatus === "COERCION_DURESS_ESCALATION" ||
          b.tacticalFlags.includes("COERCION_DURESS_ALERT")
        if (aDuress !== bDuress) return aDuress ? -1 : 1

        // Needs operator review next
        if (a.needsOperatorReview !== b.needsOperatorReview) {
          return a.needsOperatorReview ? -1 : 1
        }

        // Priority rank next
        const prioDiff =
          PRIORITY_RANK[a.priorityLevel] - PRIORITY_RANK[b.priorityLevel]
        if (prioDiff !== 0) return prioDiff

        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      })
  }, [incidents, debouncedQuery, filterMode, categoryFilter])

  const needsReviewCount = useMemo(
    () =>
      incidents.filter((i) => i.state !== "RESOLVED" && i.needsOperatorReview)
        .length,
    [incidents]
  )

  const p1Count = useMemo(
    () =>
      incidents.filter(
        (i) =>
          i.state !== "RESOLVED" &&
          i.priorityLevel === "PRIORITY_1_CRITICAL_IMMEDIATE"
      ).length,
    [incidents]
  )

  const availableRespondersCount = useMemo(
    () => responders.filter((r) => r.state === "AVAILABLE").length,
    [responders]
  )

  const archivedIncidentsCount = useMemo(
    () => incidents.filter((i) => i.state === "RESOLVED").length,
    [incidents]
  )

  const selectedIncident = useMemo(
    () =>
      incidents.find((inc) => inc.incidentId === selectedIncidentId) ?? null,
    [incidents, selectedIncidentId]
  )

  const handleSelectIncident = useCallback((incidentId: string) => {
    setSelectedIncidentId(incidentId)
    setFocusedIncidentId(incidentId)
  }, [])

  const handleFocusResponder = useCallback((responder: ResponderUnit) => {
    setFocusedResponderId(responder.responderId)
    setFleetDrawerOpen(false)
    toast.info(`Camera locked on ${responder.callsign}`, {
      description: `${responder.responderId} · ${responder.state}`,
    })
  }, [])

  // Manual responder assignment handler
  const handleManualAssign = useCallback(
    async (incidentId: string, responderId: string) => {
      let updatedFromApi: Incident | null
      try {
        updatedFromApi = await dispatchApi.manualAssignResponder(
          incidentId,
          responderId
        )
      } catch (err) {
        // Refused by the command center (unit off duty, unavailable or silent): do not fake it.
        if (err instanceof RequestRefusedError) {
          toast.error("Unit not assigned", { description: err.message })
          void fetchTelemetry()
          return
        }
        throw err
      }

      const nowIso = new Date().toISOString()
      const targetIncident = incidents.find((i) => i.incidentId === incidentId)
      const targetResponder = responders.find(
        (r) => r.responderId === responderId
      )

      if (updatedFromApi) {
        setIncidents((prev) =>
          prev.map((i) => (i.incidentId === incidentId ? updatedFromApi : i))
        )
      } else if (targetIncident) {
        const localUpdated: Incident = {
          ...targetIncident,
          assignedResponderId: responderId,
          state: "DISPATCHED",
          needsOperatorReview: false,
          dispatchedAt: nowIso,
          updatedAt: nowIso,
        }
        setIncidents((prev) =>
          prev.map((i) => (i.incidentId === incidentId ? localUpdated : i))
        )
      }

      // The unit that held the incident is released, as the command center does.
      const previousResponderId = targetIncident?.assignedResponderId ?? null
      setResponders((prev) =>
        prev.map((r) => {
          if (r.responderId === responderId) {
            return {
              ...r,
              state: "RESERVED",
              assignedIncidentId: incidentId,
              updatedAt: nowIso,
            }
          }
          if (
            r.responderId === previousResponderId &&
            r.assignedIncidentId === incidentId &&
            (r.state === "RESERVED" || r.state === "BUSY")
          ) {
            return {
              ...r,
              state: "AVAILABLE",
              assignedIncidentId: null,
              updatedAt: nowIso,
            }
          }
          return r
        })
      )

      const distKm =
        targetIncident?.coordinates &&
        targetResponder?.lat != null &&
        targetResponder?.lng != null
          ? haversineDistanceKm(
              targetIncident.coordinates.lat,
              targetIncident.coordinates.lng,
              targetResponder.lat,
              targetResponder.lng
            )
          : null

      const newAssignment: DispatchAssignment = {
        assignmentId: `asg-${Date.now()}`,
        incidentId,
        orderId: targetIncident?.sourceOrderId ?? "ord-manual",
        responderId,
        priorityLevel:
          targetIncident?.priorityLevel ?? "PRIORITY_1_CRITICAL_IMMEDIATE",
        incidentCategory:
          targetIncident?.incidentCategory ?? "VIOLENT_ASSAULT",
        status: "DISPATCHED",
        reason: `Manual operator dispatch (${operator.username})`,
        distanceKm: distKm,
        assignedAt: nowIso,
        updatedAt: nowIso,
      }
      setAssignments((prev) => [newAssignment, ...prev])

      toast.success(
        `Dispatched ${targetResponder?.callsign ?? responderId} to ${incidentId}`,
        {
          description: targetIncident
            ? `${targetIncident.victimName} · ${targetIncident.fullAddress}`
            : undefined,
        }
      )
    },
    [incidents, responders, operator.username, fetchTelemetry]
  )

  // Operator triage classification override handler
  const handleTriageOverride = useCallback(
    async (incidentId: string, payload: TriageOverrideRequest) => {
      const updatedFromApi = await dispatchApi.triageOverride(
        incidentId,
        payload
      )
      const nowIso = new Date().toISOString()

      if (updatedFromApi) {
        setIncidents((prev) =>
          prev.map((i) => (i.incidentId === incidentId ? updatedFromApi : i))
        )
        void fetchTelemetry()
      } else {
        setIncidents((prev) =>
          prev.map((inc) => {
            if (inc.incidentId !== incidentId) return inc
            const clearedReview = payload.clearOperatorReview === true
            const nextNeedsReview = clearedReview
              ? false
              : inc.needsOperatorReview
            const nextState =
              inc.state === "NEEDS_REVIEW" && !nextNeedsReview
                ? inc.assignedResponderId
                  ? "DISPATCHED"
                  : "AWAITING_RESPONDER"
                : inc.state
            return {
              ...inc,
              incidentCategory:
                payload.incidentCategory ?? inc.incidentCategory,
              priorityLevel: payload.priorityLevel ?? inc.priorityLevel,
              suspectStatus: payload.suspectStatus ?? inc.suspectStatus,
              needsOperatorReview: nextNeedsReview,
              state: nextState,
              unrecognized: clearedReview ? [] : inc.unrecognized,
              declinedResponderIds: payload.resetDeclinedResponders
                ? []
                : inc.declinedResponderIds,
              covertNotesHistory: payload.operatorNotes
                ? [
                    ...inc.covertNotesHistory,
                    `[OPERATOR ${operator.username.toUpperCase()}]: ${payload.operatorNotes}`,
                  ]
                : inc.covertNotesHistory,
              updatedAt: nowIso,
            }
          })
        )
      }

      toast.success(`Triage classification updated for ${incidentId}`, {
        description:
          payload.operatorNotes ??
          (payload.incidentCategory
            ? `${CATEGORY_LABELS[payload.incidentCategory].label}`
            : "Cleared operator review hold"),
      })
    },
    [operator.username, fetchTelemetry]
  )

  const handleActivateAndAssignResponder = useCallback(
    async (
      incidentId: string,
      unit: { responderId: string; callsign: string; lat: number; lng: number }
    ) => {
      const nowIso = new Date().toISOString()
      const registered = await dispatchApi.registerResponderPresence({
        ...unit,
        status: "AVAILABLE",
      })
      const activeUnit: ResponderUnit = registered ?? {
        responderId: unit.responderId,
        callsign: unit.callsign,
        state: "AVAILABLE",
        lat: unit.lat,
        lng: unit.lng,
        assignedIncidentId: null,
        updatedAt: nowIso,
      }
      setResponders((prev) => {
        const exists = prev.some((r) => r.responderId === activeUnit.responderId)
        if (!exists) return [...prev, activeUnit]
        return prev.map((r) =>
          r.responderId === activeUnit.responderId ? activeUnit : r
        )
      })
      await handleManualAssign(incidentId, activeUnit.responderId)
    },
    [handleManualAssign]
  )

  const simulationCounterRef = useRef(0)

  // Simulate an incoming covert distress pizza order in Calgary via command_center_service (:8084)
  // so it is persisted, auto-matched to the nearest AVAILABLE responder, and published to dispatches.assigned on Kafka
  const handleSimulateCovertDistress = useCallback(async () => {
    const nowIso = new Date().toISOString()
    const randomSuffix = Math.floor(100 + Math.random() * 899)
    const simulatedId = `inc-calgary-${randomSuffix}`
    const sourceOrderId = `ord-sim-${randomSuffix}`
    const victimId = `sim-caller-${randomSuffix}`
    const lat = 51.0379 + (Math.random() - 0.5) * 0.018
    const lng = -114.0805 + (Math.random() - 0.5) * 0.024

    // Rotate between a standard P1 covert distress order and a NEEDS_REVIEW scenario with unrecognized menu items
    const scenarioIdx = simulationCounterRef.current % 2
    simulationCounterRef.current += 1

    const isReviewScenario = scenarioIdx === 1
    const category: IncidentCategory = isReviewScenario
      ? "UNCLASSIFIED_SILENT_ALARM"
      : "UNLAWFUL_CONFINEMENT_OR_STALKING"
    const unrecognizedItems = isReviewScenario ? ["SPECIAL_GARLIC_KNOTS"] : []
    const covertNotes = isReviewScenario
      ? "Covert order decoded: LARGE UNKNOWN_ITEM + STUFFED crust + Creamy Garlic Dip + SPECIAL_GARLIC_KNOTS. Caller whispered: 'Locked in back office, please hurry — do not use sirens.'"
      : "Covert order decoded: LARGE VEGGIE_DELIGHT + STUFFED crust + Creamy Garlic Dip. Please do not ring buzzer — dog barks."

    // Ensure at least one responder unit is registered on duty in command_center_service so the simulated incident can be dispatched to a Responder
    if (responders.length === 0) {
      await dispatchApi.registerResponderPresence({
        responderId: "responder1",
        callsign: "UNIT-101",
        status: "AVAILABLE",
        lat: 51.0447,
        lng: -114.0719,
      })
    }

    const createdFromBackend = await dispatchApi.simulateIncident({
      incidentId: simulatedId,
      sourceOrderId,
      victimId,
      victimName: "Jordan Vance",
      victimPhone: "+14035550177",
      homeAddress: "820 17 Ave SW, Calgary, AB",
      emergencyContact: {
        name: "Sam Vance",
        phone: "+14035550188",
        relationship: "Partner",
      },
      incidentCategory: category,
      priorityLevel: "PRIORITY_1_CRITICAL_IMMEDIATE",
      suspectStatus: "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER",
      tacticalFlags: [
        "SILENT_APPROACH_NO_SIRENS",
        "MULTIPLE_VICTIMS",
        "STAGE_EMS_NEARBY",
      ],
      unrecognized: unrecognizedItems,
      coordinates: {
        lat,
        lng,
        accuracyMeters: 5.2,
        capturedAt: nowIso,
      },
      fullAddress:
        "820 17 Ave SW, Calgary, AB, Suite 202 (Side stairwell entrance)",
      rawCovertNotes: covertNotes,
      incidentStatus: "NEW_REPORT",
    })

    if (createdFromBackend) {
      setLiveBackend(true)
      setIncidents((prev) => {
        const exists = prev.some(
          (i) => i.incidentId === createdFromBackend.incidentId
        )
        if (exists) {
          return prev.map((i) =>
            i.incidentId === createdFromBackend.incidentId
              ? createdFromBackend
              : i
          )
        }
        return [createdFromBackend, ...prev]
      })
      void fetchTelemetry()
      setFocusedIncidentId(createdFromBackend.incidentId)
      setHighlightedId(createdFromBackend.incidentId)
      return
    }

    // Fallback when command_center_service (:8084) is offline
    const fallbackIncident: Incident = {
      incidentId: simulatedId,
      sourceOrderId,
      victimId,
      victimName: "Jordan Vance",
      victimPhone: "+14035550177",
      homeAddress: "820 17 Ave SW, Calgary, AB",
      emergencyContact: {
        name: "Sam Vance",
        phone: "+14035550188",
        relationship: "Partner",
      },
      incidentCategory: category,
      priorityLevel: "PRIORITY_1_CRITICAL_IMMEDIATE",
      suspectStatus: "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER",
      tacticalFlags: [
        "SILENT_APPROACH_NO_SIRENS",
        "MULTIPLE_VICTIMS",
        "STAGE_EMS_NEARBY",
      ],
      unrecognized: unrecognizedItems,
      coordinates: {
        lat,
        lng,
        accuracyMeters: 5.2,
        capturedAt: nowIso,
      },
      locationHistory: [
        {
          lat,
          lng,
          accuracyMeters: 5.2,
          capturedAt: nowIso,
        },
      ],
      fullAddress:
        "820 17 Ave SW, Calgary, AB, Suite 202 (Side stairwell entrance)",
      covertNotesHistory: [covertNotes],
      latestReportStatus: "NEW_REPORT",
      state: isReviewScenario ? "NEEDS_REVIEW" : "AWAITING_RESPONDER",
      needsOperatorReview: isReviewScenario,
      assignedResponderId: null,
      declinedResponderIds: [],
      createdAt: nowIso,
      updatedAt: nowIso,
      dispatchedAt: null,
      acceptedAt: null,
      enRouteAt: null,
      onSceneAt: null,
      resolvedAt: null,
    }

    setIncidents((prev) => [fallbackIncident, ...prev])
    setFocusedIncidentId(simulatedId)
    setHighlightedId(simulatedId)
    toast.error("Covert Distress Order Decoded (Local Simulation)", {
      description: `${fallbackIncident.victimName} · ${fallbackIncident.fullAddress}`,
    })
  }, [responders.length, fetchTelemetry])

  const handleLocateArchivedIncidentOnMap = useCallback((incident: Incident) => {
    setArchiveOpen(false)
    setFilterMode("RESOLVED")
    setCategoryFilter(null)
    setQuery("")
    setFocusedIncidentId(incident.incidentId)
    setHighlightedId(incident.incidentId)
    toast.info(`Located archived incident ${incident.incidentId}`, {
      description: `${incident.victimName} · ${incident.fullAddress}`,
    })
  }, [])

  const handleAppendAfterActionNote = useCallback(
    async (incidentId: string, operatorNotes: string) => {
      await handleTriageOverride(incidentId, { operatorNotes })
    },
    [handleTriageOverride]
  )

  const handleSeedSampleArchivedIncidents = useCallback(() => {
    const nowMs = Date.now()
    const isoMinusMinutes = (mins: number) =>
      new Date(nowMs - mins * 60_000).toISOString()

    const sampleCompleted: Incident = {
      incidentId: "inc-arch-901",
      sourceOrderId: "ord-arch-901",
      victimId: "customer1",
      victimName: "Elena Rostova",
      victimPhone: "+14035550112",
      homeAddress: "412 Memorial Dr NW, Calgary, AB",
      emergencyContact: {
        name: "Victor Rostov",
        phone: "+14035550119",
        relationship: "Brother",
      },
      incidentCategory: "VIOLENT_ASSAULT",
      priorityLevel: "PRIORITY_1_CRITICAL_IMMEDIATE",
      suspectStatus: "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER",
      tacticalFlags: ["SILENT_APPROACH_NO_SIRENS", "STAGE_EMS_NEARBY"],
      unrecognized: [],
      coordinates: {
        lat: 51.0548,
        lng: -114.0708,
        accuracyMeters: 4.1,
        capturedAt: isoMinusMinutes(22),
      },
      locationHistory: [
        {
          lat: 51.0532,
          lng: -114.0731,
          accuracyMeters: 5.0,
          capturedAt: isoMinusMinutes(34),
        },
        {
          lat: 51.0541,
          lng: -114.0719,
          accuracyMeters: 4.5,
          capturedAt: isoMinusMinutes(29),
        },
        {
          lat: 51.0548,
          lng: -114.0708,
          accuracyMeters: 4.1,
          capturedAt: isoMinusMinutes(22),
        },
      ],
      fullAddress: "412 Memorial Dr NW, Apt 4B, Calgary, AB",
      covertNotesHistory: [
        "Covert order decoded: LARGE SUPREME_SPECIAL + STUFFED crust + Creamy Garlic Dip.",
        "[OPERATOR DISPATCHER1]: Confirmed silent approach with UNIT-101; EMS staged 2 blocks east.",
      ],
      latestReportStatus: "SITUATION_UPDATE",
      state: "RESOLVED",
      needsOperatorReview: false,
      assignedResponderId: "responder1",
      declinedResponderIds: [],
      createdAt: isoMinusMinutes(35),
      updatedAt: isoMinusMinutes(18),
      dispatchedAt: isoMinusMinutes(34),
      acceptedAt: isoMinusMinutes(33),
      enRouteAt: isoMinusMinutes(31),
      onSceneAt: isoMinusMinutes(24),
      resolvedAt: isoMinusMinutes(18),
    }

    const sampleDuressResolved: Incident = {
      incidentId: "inc-arch-902",
      sourceOrderId: "ord-arch-902",
      victimId: "customer2",
      victimName: "Marcus Sterling",
      victimPhone: "+14035550144",
      homeAddress: "1108 10 Ave SW, Calgary, AB",
      emergencyContact: {
        name: "Claire Sterling",
        phone: "+14035550145",
        relationship: "Spouse",
      },
      incidentCategory: "UNLAWFUL_CONFINEMENT_OR_STALKING",
      priorityLevel: "PRIORITY_1_CRITICAL_IMMEDIATE",
      suspectStatus: "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER",
      tacticalFlags: [
        "COERCION_DURESS_ALERT",
        "SILENT_APPROACH_NO_SIRENS",
        "CHILDREN_PRESENT_IN_RESIDENCE",
      ],
      unrecognized: [],
      coordinates: {
        lat: 51.0442,
        lng: -114.0865,
        accuracyMeters: 3.8,
        capturedAt: isoMinusMinutes(55),
      },
      locationHistory: [
        {
          lat: 51.0435,
          lng: -114.0878,
          accuracyMeters: 4.2,
          capturedAt: isoMinusMinutes(68),
        },
        {
          lat: 51.0442,
          lng: -114.0865,
          accuracyMeters: 3.8,
          capturedAt: isoMinusMinutes(55),
        },
      ],
      fullAddress: "1108 10 Ave SW, Unit 904, Calgary, AB",
      covertNotesHistory: [
        "Initial covert order decoded: MEDIUM VEGGIE_DELIGHT + Extra Napkins.",
        "Universal Duress Code 9999 entered on order cancellation screen — escalated to P1 Critical.",
        "[OPERATOR DISPATCHER1]: Suspect taken into custody by CPS tactical team; victims safe.",
      ],
      latestReportStatus: "COERCION_DURESS_ESCALATION",
      state: "RESOLVED",
      needsOperatorReview: false,
      assignedResponderId: "responder2",
      declinedResponderIds: ["responder1"],
      createdAt: isoMinusMinutes(70),
      updatedAt: isoMinusMinutes(48),
      dispatchedAt: isoMinusMinutes(68),
      acceptedAt: isoMinusMinutes(67),
      enRouteAt: isoMinusMinutes(65),
      onSceneAt: isoMinusMinutes(56),
      resolvedAt: isoMinusMinutes(48),
    }

    const sampleCancelled: Incident = {
      incidentId: "inc-arch-903",
      sourceOrderId: "ord-arch-903",
      victimId: "customer3",
      victimName: "Priya Dhaliwal",
      victimPhone: "+14035550199",
      homeAddress: "2404 Kensington Rd NW, Calgary, AB",
      emergencyContact: {
        name: "Rohan Dhaliwal",
        phone: "+14035550198",
        relationship: "Parent",
      },
      incidentCategory: "DOMESTIC_DISTURBANCE",
      priorityLevel: "PRIORITY_2_URGENT",
      suspectStatus: "SUSPECT_FLED_SCENE",
      tacticalFlags: [],
      unrecognized: [],
      coordinates: {
        lat: 51.0525,
        lng: -114.0938,
        accuracyMeters: 6.0,
        capturedAt: isoMinusMinutes(95),
      },
      locationHistory: [
        {
          lat: 51.0525,
          lng: -114.0938,
          accuracyMeters: 6.0,
          capturedAt: isoMinusMinutes(95),
        },
      ],
      fullAddress: "2404 Kensington Rd NW, Calgary, AB",
      covertNotesHistory: [
        "Covert order decoded: MEDIUM PEPPERONI_FEAST + THIN crust.",
        "[SYSTEM] Order cancelled by caller with verified safe PIN; incident closed.",
      ],
      latestReportStatus: "CANCELLATION_REQUESTED",
      state: "RESOLVED",
      needsOperatorReview: false,
      assignedResponderId: "responder1",
      declinedResponderIds: [],
      createdAt: isoMinusMinutes(96),
      updatedAt: isoMinusMinutes(91),
      dispatchedAt: isoMinusMinutes(95),
      acceptedAt: isoMinusMinutes(94),
      enRouteAt: null,
      onSceneAt: null,
      resolvedAt: isoMinusMinutes(91),
    }

    setIncidents((prev) => {
      const existingIds = new Set(prev.map((i) => i.incidentId))
      const additions = [
        sampleCompleted,
        sampleDuressResolved,
        sampleCancelled,
      ].filter((s) => !existingIds.has(s.incidentId))
      return [...additions, ...prev]
    })

    const sampleAssignments: DispatchAssignment[] = [
      {
        assignmentId: "asg-arch-901-disp",
        incidentId: "inc-arch-901",
        orderId: "ord-arch-901",
        responderId: "responder1",
        priorityLevel: "PRIORITY_1_CRITICAL_IMMEDIATE",
        incidentCategory: "VIOLENT_ASSAULT",
        status: "DISPATCHED",
        reason: null,
        distanceKm: 1.4,
        assignedAt: isoMinusMinutes(34),
        updatedAt: isoMinusMinutes(34),
      },
      {
        assignmentId: "asg-arch-901-res",
        incidentId: "inc-arch-901",
        orderId: "ord-arch-901",
        responderId: "responder1",
        priorityLevel: "PRIORITY_1_CRITICAL_IMMEDIATE",
        incidentCategory: "VIOLENT_ASSAULT",
        status: "RESOLVED",
        reason: "Scene secured; EMS transport completed",
        distanceKm: 0.0,
        assignedAt: isoMinusMinutes(34),
        updatedAt: isoMinusMinutes(18),
      },
      {
        assignmentId: "asg-arch-902-dec",
        incidentId: "inc-arch-902",
        orderId: "ord-arch-902",
        responderId: "responder1",
        priorityLevel: "PRIORITY_1_CRITICAL_IMMEDIATE",
        incidentCategory: "UNLAWFUL_CONFINEMENT_OR_STALKING",
        status: "DECLINED",
        reason: "ENGAGED_ON_PRIOR_CALL",
        distanceKm: 2.1,
        assignedAt: isoMinusMinutes(69),
        updatedAt: isoMinusMinutes(68),
      },
      {
        assignmentId: "asg-arch-902-res",
        incidentId: "inc-arch-902",
        orderId: "ord-arch-902",
        responderId: "responder2",
        priorityLevel: "PRIORITY_1_CRITICAL_IMMEDIATE",
        incidentCategory: "UNLAWFUL_CONFINEMENT_OR_STALKING",
        status: "RESOLVED",
        reason: "Duress 9999 intervention completed",
        distanceKm: 0.9,
        assignedAt: isoMinusMinutes(68),
        updatedAt: isoMinusMinutes(48),
      },
      {
        assignmentId: "asg-arch-903-canc",
        incidentId: "inc-arch-903",
        orderId: "ord-arch-903",
        responderId: "responder1",
        priorityLevel: "PRIORITY_2_URGENT",
        incidentCategory: "DOMESTIC_DISTURBANCE",
        status: "CANCELLED",
        reason: "Verified caller PIN cancellation — unit stood down",
        distanceKm: 1.8,
        assignedAt: isoMinusMinutes(95),
        updatedAt: isoMinusMinutes(91),
      },
    ]

    setAssignments((prev) => {
      const existingIds = new Set(prev.map((a) => a.assignmentId))
      const additions = sampleAssignments.filter(
        (a) => !existingIds.has(a.assignmentId)
      )
      return [...additions, ...prev]
    })

    toast.success("Loaded 3 sample archived incidents", {
      description:
        "Includes Responder Completed, Duress 9999 Resolved, and Verified Safe-PIN Cancelled cases.",
    })
  }, [])

  const handleOperatorLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setAuthLoading(true)
    try {
      const session = await loginDispatcherWithKeycloak(
        selectedPresetUser,
        passwordInput
      )
      setOperator(session)
      setAuthModalOpen(false)
      toast.success(`Authenticated as ${session.fullName}`, {
        description: `${session.consoleId} · Mode: ${
          session.mode === "keycloak"
            ? "Keycloak OIDC JWT"
            : "Local Tactical Console"
        }`,
      })
      void fetchTelemetry()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Authentication failed"
      )
    } finally {
      setAuthLoading(false)
    }
  }

  return (
    <div className="flex h-dvh w-screen overflow-hidden bg-background text-foreground select-none">
      <Toaster position="bottom-right" richColors closeButton />

      {/* Left Tactical Navigation Rail (modeled on filipino-fill's spatial layout) */}
      <aside
        aria-label="Command Center Navigation Rail"
        className="z-30 flex w-14 shrink-0 flex-col items-center justify-between border-r border-border bg-card/95 py-3 backdrop-blur-xl"
      >
        <div className="flex flex-col items-center gap-3">
          {/* Brand Emblem */}
          <div
            className="flex size-9 items-center justify-center rounded-xl bg-red-600 text-white shadow-md shadow-red-600/25"
            title="Pizza Co. Covert Emergency Dispatch Command Center"
          >
            <Siren className="size-5" />
          </div>

          {/* Toggle Queue Panel */}
          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            aria-expanded={panelOpen}
            aria-controls={queuePanelId}
            title={
              panelOpen
                ? "Collapse Incident Queue (/)"
                : "Expand Incident Queue (/)"
            }
            className={`group relative flex size-9 items-center justify-center rounded-xl border transition-colors ${
              panelOpen
                ? "border-primary/40 bg-primary/15 text-primary"
                : "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <PanelLeftOpen className="size-4.5" />
            {needsReviewCount > 0 && (
              <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-red-600 text-[9px] font-bold text-white">
                {needsReviewCount}
              </span>
            )}
            <span
              role="tooltip"
              className="pointer-events-none absolute left-full z-50 ml-3 hidden whitespace-nowrap rounded-lg border border-border bg-popover px-2.5 py-1 text-xs font-medium text-popover-foreground shadow-lg group-hover:block group-focus-visible:block"
            >
              {panelOpen
                ? "Collapse Active Incident Queue (/)"
                : "Expand Active Incident Queue (/)"}
            </span>
          </button>

          {/* Toggle Responder Fleet Drawer */}
          <button
            type="button"
            onClick={() => setFleetDrawerOpen((v) => !v)}
            title="Calgary Responder Fleet & Assignments"
            className={`group relative flex size-9 items-center justify-center rounded-xl border transition-colors ${
              fleetDrawerOpen
                ? "border-primary/40 bg-primary/15 text-primary"
                : "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <Radio className="size-4.5" />
            <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-emerald-600 text-[9px] font-bold text-white">
              {availableRespondersCount}
            </span>
            <span
              role="tooltip"
              className="pointer-events-none absolute left-full z-50 ml-3 hidden whitespace-nowrap rounded-lg border border-border bg-popover px-2.5 py-1 text-xs font-medium text-popover-foreground shadow-lg group-hover:block group-focus-visible:block"
            >
              Calgary Responder Fleet &amp; Assignments
            </span>
          </button>

          {/* Launch Incident Archive & After-Action Review Dialog */}
          <button
            type="button"
            onClick={() => setArchiveOpen((v) => !v)}
            aria-expanded={archiveOpen}
            title="Incident Archive — Review Resolved, Completed & Cancelled Incidents (A)"
            className={`group relative flex size-9 items-center justify-center rounded-xl border transition-colors ${
              archiveOpen
                ? "border-primary/40 bg-primary/15 text-primary"
                : "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <Archive className="size-4.5" />
            {archivedIncidentsCount > 0 && (
              <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-sky-600 text-[9px] font-bold text-white">
                {archivedIncidentsCount}
              </span>
            )}
            <span
              role="tooltip"
              className="pointer-events-none absolute left-full z-50 ml-3 hidden whitespace-nowrap rounded-lg border border-border bg-popover px-2.5 py-1 text-xs font-medium text-popover-foreground shadow-lg group-hover:block group-focus-visible:block"
            >
              Incident Archive — Review Resolved, Completed &amp; Cancelled
              Incidents (A)
            </span>
          </button>

          {/* Simulate Incoming Covert Order */}
          <button
            type="button"
            onClick={handleSimulateCovertDistress}
            title="Simulate Incoming Covert Distress Order (Kafka / Adapter Test)"
            className="group relative flex size-9 items-center justify-center rounded-xl border border-transparent text-amber-500 transition-colors hover:border-amber-500/30 hover:bg-amber-500/15"
          >
            <PlusCircle className="size-4.5" />
            <span
              role="tooltip"
              className="pointer-events-none absolute left-full z-50 ml-3 hidden whitespace-nowrap rounded-lg border border-border bg-popover px-2.5 py-1 text-xs font-medium text-popover-foreground shadow-lg group-hover:block group-focus-visible:block"
            >
              Simulate Incoming Covert Distress Order
            </span>
          </button>

          {/* Sync / Refresh Telemetry */}
          <button
            type="button"
            onClick={() => void fetchTelemetry()}
            title="Sync with command_center_service (:8084)"
            className="group relative flex size-9 items-center justify-center rounded-xl border border-transparent text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <RefreshCw
              className={`size-4 ${syncing ? "animate-spin text-primary" : ""}`}
            />
            <span
              role="tooltip"
              className="pointer-events-none absolute left-full z-50 ml-3 hidden whitespace-nowrap rounded-lg border border-border bg-popover px-2.5 py-1 text-xs font-medium text-popover-foreground shadow-lg group-hover:block group-focus-visible:block"
            >
              Sync Telemetry with Command Center Service (:8084)
            </span>
          </button>
        </div>

        <div className="flex flex-col items-center gap-2.5">
          {/* Theme Switcher */}
          <button
            type="button"
            onClick={toggleTheme}
            title={
              theme === "dark"
                ? "Switch to CARTO Positron (Light Map)"
                : "Switch to CARTO Dark Matter (Dark Map)"
            }
            className="flex size-9 items-center justify-center rounded-xl border border-transparent text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            {theme === "dark" ? (
              <Sun className="size-4.5 text-amber-400" />
            ) : (
              <Moon className="size-4.5" />
            )}
          </button>

          {/* Operator Profile / Keycloak Auth Trigger */}
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            title={`Operator: ${operator.fullName} (${operator.username})`}
            className="flex size-9 items-center justify-center rounded-xl border border-border bg-muted/60 text-xs font-bold text-foreground transition-colors hover:border-primary/50 hover:bg-primary/15"
          >
            {operator.fullName
              .split(" ")
              .map((n) => n[0])
              .join("")}
          </button>
        </div>
      </aside>

      {/* Main Full-Bleed MapLibre Canvas + Floating Overlays */}
      <main className="relative flex-1 overflow-hidden">
        <DispatchMap
          incidents={filteredIncidents}
          responders={responders}
          routesByIncidentId={routesByIncidentId}
          responderTrailsByIncidentId={responderTrailsByIncidentId}
          highlightedIncidentId={highlightedId}
          focusedIncidentId={focusedIncidentId}
          focusedResponderId={focusedResponderId}
          theme={theme}
          onSelectIncident={handleSelectIncident}
          onHighlightIncident={setHighlightedId}
          panelOpen={panelOpen}
        />

        {/* Floating Top-Left Incident Queue Panel (or Collapsed Pill) */}
        <AnimatePresence mode="wait">
          {panelOpen ? (
            <IncidentQueuePanel
              key="queue-open"
              panelId={queuePanelId}
              incidents={filteredIncidents}
              responders={responders}
              routesByIncidentId={routesByIncidentId}
              query={query}
              onQueryChange={setQuery}
              filterMode={filterMode}
              onFilterModeChange={setFilterMode}
              categoryFilter={categoryFilter}
              onCategoryFilterChange={setCategoryFilter}
              highlightedId={highlightedId}
              onHighlight={setHighlightedId}
              onSelect={handleSelectIncident}
              inputRef={searchInputRef}
              onCollapse={() => setPanelOpen(false)}
              needsReviewCount={needsReviewCount}
              p1Count={p1Count}
            />
          ) : (
            <motion.div
              key="queue-collapsed"
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              className="pointer-events-auto absolute top-4 left-4 z-20"
            >
              <button
                type="button"
                onClick={() => setPanelOpen(true)}
                aria-expanded={false}
                aria-controls={queuePanelId}
                className="flex items-center gap-2.5 rounded-2xl border border-border bg-card/92 px-3.5 py-2.5 text-xs font-semibold text-foreground shadow-xl backdrop-blur-xl transition-colors hover:border-primary/40"
              >
                <ShieldAlert className="size-4 text-red-500" />
                <span>Tactical Queue ({filteredIncidents.length})</span>
                {p1Count > 0 && (
                  <span className="rounded-md bg-red-500/15 px-1.5 py-0.5 text-[10px] font-bold text-red-600 dark:text-red-400">
                    {p1Count} P1
                  </span>
                )}
                <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  /
                </kbd>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Top-Right Telemetry & Operator Console Status Pill */}
        <div className="pointer-events-auto absolute top-4 right-4 z-20 flex flex-wrap items-center gap-2">
          {/* Socket.IO / Backend Status Pill */}
          <div
            data-testid="cc-connection"
            data-socket={socketConnected ? "live" : liveBackend ? "rest" : "offline"}
            className="flex items-center gap-2 rounded-2xl border border-border bg-card/90 px-3 py-1.5 text-xs shadow-lg backdrop-blur-xl"
          >
            {socketConnected ? (
              <span className="flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                <Wifi className="size-3.5" />
                Socket.IO Live
              </span>
            ) : (
              <span className="flex items-center gap-1.5 font-medium text-amber-600 dark:text-amber-400">
                <WifiOff className="size-3.5" />
                {liveBackend ? "REST Connected" : "Backend Offline"}
              </span>
            )}
            <span className="text-border">|</span>
            <button
              type="button"
              onClick={() => setFleetDrawerOpen(true)}
              className="flex items-center gap-1.5 font-medium text-foreground transition-colors hover:text-primary"
            >
              <Activity className="size-3.5 text-emerald-500" />
              <span>
                {availableRespondersCount}/{responders.length} Units Ready
              </span>
            </button>
          </div>

          {/* Operator Session Pill */}
          <button
            type="button"
            data-testid="cc-operator-pill"
            onClick={() => setAuthModalOpen(true)}
            className="flex items-center gap-2 rounded-2xl border border-border bg-card/90 px-3 py-1.5 text-xs font-medium text-foreground shadow-lg backdrop-blur-xl transition-colors hover:border-primary/40"
          >
            <UserCheck className="size-3.5 text-primary" />
            <span>{operator.fullName}</span>
            <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              {operator.username}
            </span>
          </button>
        </div>
      </main>

      {/* Responder Fleet & Assignment Log Drawer */}
      <ResponderFleetDrawer
        open={fleetDrawerOpen}
        onClose={() => setFleetDrawerOpen(false)}
        responders={responders}
        assignments={assignments}
        incidents={incidents}
        onFocusResponder={handleFocusResponder}
        onOpenIncident={(id) => {
          setFleetDrawerOpen(false)
          handleSelectIncident(id)
        }}
      />

      {/* Incident Triage & Manual Dispatch Dialog */}
      <IncidentDialog
        incident={selectedIncident}
        responders={responders}
        assignments={assignments}
        route={
          selectedIncident
            ? routesByIncidentId[selectedIncident.incidentId]
            : undefined
        }
        traversedTrail={
          selectedIncident
            ? responderTrailsByIncidentId[selectedIncident.incidentId]
            : undefined
        }
        onFrameRouteOnMap={(incidentId) => {
          setSelectedIncidentId(null)
          setFocusedIncidentId(null)
          requestAnimationFrame(() => {
            setFocusedIncidentId(incidentId)
            setHighlightedId(incidentId)
          })
        }}
        onClose={() => setSelectedIncidentId(null)}
        onManualAssign={handleManualAssign}
        onTriageOverride={handleTriageOverride}
        onActivateAndAssignResponder={handleActivateAndAssignResponder}
      />

      {/* Incident Archive & After-Action Review Dialog */}
      <IncidentArchiveDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        incidents={incidents}
        responders={responders}
        assignments={assignments}
        onLocateIncidentOnMap={handleLocateArchivedIncidentOnMap}
        onAppendAfterActionNote={handleAppendAfterActionNote}
        onSeedSampleArchivedIncidents={handleSeedSampleArchivedIncidents}
      />

      {/* Keycloak Dispatcher OIDC Authentication Modal */}
      <AnimatePresence>
        {authModalOpen && (
          <>
            <motion.div
              key="auth-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setAuthModalOpen(false)}
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs"
            />
            <motion.div
              key="auth-dialog"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="fixed top-1/2 left-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-card p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex size-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
                    <KeyRound className="size-4.5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-foreground">
                      Command Center Operator Login
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Keycloak OIDC (`pizza-co` realm · `command-center-web`)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(false)}
                  className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="size-4" />
                </button>
              </div>

              <form onSubmit={handleOperatorLogin} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-foreground">
                    Provisioned Dispatcher Account
                  </label>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    {PROVISIONED_DISPATCHERS.map((d) => {
                      const active = selectedPresetUser === d.username
                      return (
                        <button
                          key={d.username}
                          type="button"
                          onClick={() => {
                            setSelectedPresetUser(d.username)
                            setPasswordInput(d.password)
                          }}
                          className={`rounded-xl border p-2.5 text-left transition-colors ${
                            active
                              ? "border-primary bg-primary/10"
                              : "border-border bg-background/60 hover:border-primary/40"
                          }`}
                        >
                          <div className="font-mono text-xs font-bold text-foreground">
                            {d.username}
                          </div>
                          <div className="text-[11px] font-medium text-muted-foreground">
                            {d.fullName}
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] text-primary">
                            {d.consoleId}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-foreground">
                    Password
                  </label>
                  <input
                    type="password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 font-mono text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(false)}
                    className="rounded-xl border border-border px-3.5 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    {authLoading
                      ? "Authenticating..."
                      : "Switch Operator Session"}
                  </button>
                </div>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
