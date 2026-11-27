import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react"
import { useCommandCenterSocket } from "@/hooks/useCommandCenterSocket"
import { dispatchApi } from "@/services/api"
import type {
  DispatchAssignment,
  Incident,
  IncidentLocationUpdatedEvent,
  ResponderUnit,
} from "@/types"
import { upsertBy } from "../model"

/**
 * The command center's state as the dashboard sees it, and the ways to change it locally.
 * Actions depend on this interface rather than on how the data is loaded.
 */
export interface DispatchStore {
  incidents: Incident[]
  responders: ResponderUnit[]
  assignments: DispatchAssignment[]
  setIncidents: Dispatch<SetStateAction<Incident[]>>
  setResponders: Dispatch<SetStateAction<ResponderUnit[]>>
  setAssignments: Dispatch<SetStateAction<DispatchAssignment[]>>
  /** Records that the backend answered, so the status pill stops saying "offline". */
  markLive: () => void
  /** Reloads incidents, responders and assignments from command_center_service. */
  refresh: (signal?: AbortSignal) => Promise<void>
}

export interface DispatchData extends DispatchStore {
  liveBackend: boolean
  syncing: boolean
  socketConnected: boolean
}

interface Options {
  /** Called with the previous copy (if any) before a pushed incident is stored. */
  onIncidentPushed?: (existing: Incident | undefined, incoming: Incident) => void
}

const byIncidentId = (i: Incident) => i.incidentId
const byResponderId = (r: ResponderUnit) => r.responderId

/** Loads the command center's state over REST and keeps it current from the Socket.IO stream. */
export function useDispatchData({ onIncidentPushed }: Options = {}): DispatchData {
  const [incidents, setIncidents] = useState<Incident[]>([])
  const [responders, setResponders] = useState<ResponderUnit[]>([])
  const [assignments, setAssignments] = useState<DispatchAssignment[]>([])
  const [liveBackend, setLiveBackend] = useState(false)
  const [syncing, setSyncing] = useState(false)

  const incidentsRef = useRef<Incident[]>(incidents)
  incidentsRef.current = incidents
  const onIncidentPushedRef = useRef(onIncidentPushed)
  onIncidentPushedRef.current = onIncidentPushed

  const markLive = useCallback(() => setLiveBackend(true), [])

  const refresh = useCallback(async (signal?: AbortSignal) => {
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

  const handleIncidentUpsert = useCallback((incoming: Incident) => {
    setLiveBackend(true)
    const existing = incidentsRef.current.find((i) => i.incidentId === incoming.incidentId)
    onIncidentPushedRef.current?.(existing, incoming)
    setIncidents((prev) => upsertBy(prev, incoming, byIncidentId, "start"))
  }, [])

  const handleResponderUpsert = useCallback((incoming: ResponderUnit) => {
    setLiveBackend(true)
    setResponders((prev) => upsertBy(prev, incoming, byResponderId, "end"))
  }, [])

  const handleAssignmentAppended = useCallback((incoming: DispatchAssignment) => {
    setLiveBackend(true)
    setAssignments((prev) => [
      incoming,
      ...prev.filter((a) => a.assignmentId !== incoming.assignmentId),
    ])
  }, [])

  const handleIncidentLocationUpdated = useCallback((incoming: IncidentLocationUpdatedEvent) => {
    setLiveBackend(true)
    setIncidents((prev) =>
      prev.map((inc) =>
        inc.incidentId !== incoming.incidentId || inc.state === "RESOLVED"
          ? inc
          : {
              ...inc,
              coordinates: incoming.coordinates,
              locationHistory: incoming.locationHistory,
              updatedAt: incoming.updatedAt,
            }
      )
    )
  }, [])

  const { socketConnected } = useCommandCenterSocket({
    onIncidentUpsert: handleIncidentUpsert,
    onIncidentLocationUpdated: handleIncidentLocationUpdated,
    onResponderUpsert: handleResponderUpsert,
    onAssignmentAppended: handleAssignmentAppended,
  })

  // Load on mount, and again whenever the socket (re)connects, so nothing missed while offline is lost.
  useEffect(() => {
    const controller = new AbortController()
    void refresh(controller.signal)
    return () => controller.abort()
  }, [refresh])

  useEffect(() => {
    if (!socketConnected) return
    const controller = new AbortController()
    void refresh(controller.signal)
    return () => controller.abort()
  }, [socketConnected, refresh])

  return {
    incidents,
    responders,
    assignments,
    setIncidents,
    setResponders,
    setAssignments,
    markLive,
    refresh,
    liveBackend,
    syncing,
    socketConnected,
  }
}
