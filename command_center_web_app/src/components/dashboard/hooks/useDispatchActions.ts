import { useCallback, useRef } from "react"
import { toast } from "sonner"
import { dispatchApi, RequestRefusedError } from "@/services/api"
import { CATEGORY_LABELS, type Incident, type TriageOverrideRequest } from "@/types"
import {
  applyTriageOverride,
  availableUnit,
  buildManualAssignment,
  buildSampleArchive,
  buildSimulatedDistressOrder,
  DEFAULT_SIMULATION_UNIT,
  markDispatched,
  prependMissing,
  reassignResponders,
  upsertBy,
  type ActivatedUnit,
} from "../model"
import type { DispatchStore } from "./useDispatchData"

interface Options {
  store: DispatchStore
  operatorUsername: string
  /** Brings an incident into view on the map and in the queue. */
  spotlightIncident: (incidentId: string) => void
}

const byIncidentId = (i: Incident) => i.incidentId
const replaceIncident = (incidentId: string, next: Incident) => (prev: Incident[]) =>
  prev.map((i) => (i.incidentId === incidentId ? next : i))

/**
 * Everything a dispatcher can do to incidents and units. Each action asks command_center_service
 * first, and mirrors the change locally when the service does not return the updated record.
 */
export function useDispatchActions({ store, operatorUsername, spotlightIncident }: Options) {
  const { incidents, responders, setIncidents, setResponders, setAssignments, markLive, refresh } =
    store

  const manualAssign = useCallback(
    async (incidentId: string, responderId: string) => {
      let updatedFromApi: Incident | null
      try {
        updatedFromApi = await dispatchApi.manualAssignResponder(incidentId, responderId)
      } catch (err) {
        // Refused by the command center (unit off duty, unavailable or silent): do not fake it.
        if (err instanceof RequestRefusedError) {
          toast.error("Unit not assigned", { description: err.message })
          void refresh()
          return
        }
        throw err
      }

      const nowIso = new Date().toISOString()
      const incident = incidents.find((i) => i.incidentId === incidentId)
      const responder = responders.find((r) => r.responderId === responderId)

      if (updatedFromApi) {
        setIncidents(replaceIncident(incidentId, updatedFromApi))
      } else if (incident) {
        setIncidents(replaceIncident(incidentId, markDispatched(incident, responderId, nowIso)))
      }

      const previousResponderId = incident?.assignedResponderId ?? null
      setResponders((prev) =>
        reassignResponders(prev, incidentId, responderId, previousResponderId, nowIso)
      )
      setAssignments((prev) => [
        buildManualAssignment({ incidentId, responderId, incident, responder, operatorUsername, nowIso }),
        ...prev,
      ])

      toast.success(`Dispatched ${responder?.callsign ?? responderId} to ${incidentId}`, {
        description: incident ? `${incident.victimName} · ${incident.fullAddress}` : undefined,
      })
    },
    [incidents, responders, operatorUsername, refresh, setIncidents, setResponders, setAssignments]
  )

  const triageOverride = useCallback(
    async (incidentId: string, payload: TriageOverrideRequest) => {
      const updatedFromApi = await dispatchApi.triageOverride(incidentId, payload)

      if (updatedFromApi) {
        setIncidents(replaceIncident(incidentId, updatedFromApi))
        void refresh()
      } else {
        const nowIso = new Date().toISOString()
        setIncidents((prev) =>
          prev.map((inc) =>
            inc.incidentId === incidentId
              ? applyTriageOverride(inc, payload, operatorUsername, nowIso)
              : inc
          )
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
    [operatorUsername, refresh, setIncidents]
  )

  const appendAfterActionNote = useCallback(
    (incidentId: string, operatorNotes: string) => triageOverride(incidentId, { operatorNotes }),
    [triageOverride]
  )

  /** Puts an off-duty unit on duty, then assigns it. */
  const activateAndAssignResponder = useCallback(
    async (incidentId: string, unit: ActivatedUnit) => {
      const nowIso = new Date().toISOString()
      const registered = await dispatchApi.registerResponderPresence({
        ...unit,
        status: "AVAILABLE",
      })
      const activeUnit = registered ?? availableUnit(unit, nowIso)
      setResponders((prev) => upsertBy(prev, activeUnit, (r) => r.responderId, "end"))
      await manualAssign(incidentId, activeUnit.responderId)
    },
    [manualAssign, setResponders]
  )

  const simulationRuns = useRef(0)

  /**
   * Sends a made-up covert distress order to command_center_service, which persists it, matches the
   * nearest AVAILABLE unit and publishes dispatches.assigned. Shows it locally if the service is offline.
   */
  const simulateCovertDistress = useCallback(async () => {
    const { request, fallbackIncident } = buildSimulatedDistressOrder(
      simulationRuns.current,
      new Date().toISOString()
    )
    simulationRuns.current += 1

    // Make sure some unit is on duty, so the simulated incident can be dispatched.
    if (responders.length === 0) {
      await dispatchApi.registerResponderPresence({ ...DEFAULT_SIMULATION_UNIT })
    }

    const created = await dispatchApi.simulateIncident(request)
    if (created) {
      markLive()
      setIncidents((prev) => upsertBy(prev, created, byIncidentId, "start"))
      void refresh()
      spotlightIncident(created.incidentId)
      return
    }

    setIncidents((prev) => [fallbackIncident, ...prev])
    spotlightIncident(fallbackIncident.incidentId)
    toast.error("Covert Distress Order Decoded (Local Simulation)", {
      description: `${fallbackIncident.victimName} · ${fallbackIncident.fullAddress}`,
    })
  }, [responders.length, markLive, refresh, setIncidents, spotlightIncident])

  const seedSampleArchive = useCallback(() => {
    const sample = buildSampleArchive(Date.now())
    setIncidents((prev) => prependMissing(prev, sample.incidents, byIncidentId))
    setAssignments((prev) => prependMissing(prev, sample.assignments, (a) => a.assignmentId))
    toast.success("Loaded 3 sample archived incidents", {
      description:
        "Includes Responder Completed, Duress 9999 Resolved, and Verified Safe-PIN Cancelled cases.",
    })
  }, [setIncidents, setAssignments])

  return {
    manualAssign,
    triageOverride,
    appendAfterActionNote,
    activateAndAssignResponder,
    simulateCovertDistress,
    seedSampleArchive,
  }
}
