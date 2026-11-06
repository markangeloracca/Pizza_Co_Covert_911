import { useEffect, useRef, useState } from "react"
import { io, type Socket } from "socket.io-client"
import { getStoredOperatorSession } from "@/services/auth"
import type {
  DispatchAssignment,
  Incident,
  IncidentLocationUpdatedEvent,
  ResponderUnit,
} from "@/types"

interface UseCommandCenterSocketOptions {
  onIncidentUpsert: (incident: Incident) => void
  onIncidentLocationUpdated?: (event: IncidentLocationUpdatedEvent) => void
  onResponderUpsert: (responder: ResponderUnit) => void
  onAssignmentAppended?: (assignment: DispatchAssignment) => void
}

export function useCommandCenterSocket({
  onIncidentUpsert,
  onIncidentLocationUpdated,
  onResponderUpsert,
  onAssignmentAppended,
}: UseCommandCenterSocketOptions) {
  const [socketConnected, setSocketConnected] = useState(false)

  const onIncidentUpsertRef = useRef(onIncidentUpsert)
  const onIncidentLocationUpdatedRef = useRef(onIncidentLocationUpdated)
  const onResponderUpsertRef = useRef(onResponderUpsert)
  const onAssignmentAppendedRef = useRef(onAssignmentAppended)

  useEffect(() => {
    onIncidentUpsertRef.current = onIncidentUpsert
    onIncidentLocationUpdatedRef.current = onIncidentLocationUpdated
    onResponderUpsertRef.current = onResponderUpsert
    onAssignmentAppendedRef.current = onAssignmentAppended
  }, [
    onIncidentUpsert,
    onIncidentLocationUpdated,
    onResponderUpsert,
    onAssignmentAppended,
  ])

  useEffect(() => {
    const socketUrl = import.meta.env.VITE_SOCKET_IO_URL || window.location.origin
    const session = getStoredOperatorSession()

    const socket: Socket = io(socketUrl, {
      path: "/socket.io",
      transports: ["polling"],
      upgrade: false,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 2000,
      auth: session.accessToken ? { token: session.accessToken } : undefined,
    })

    socket.on("connect", () => setSocketConnected(true))
    socket.on("disconnect", () => setSocketConnected(false))
    socket.on("connect_error", () => setSocketConnected(false))

    socket.on("incident:created", (incident: Incident) => {
      onIncidentUpsertRef.current(incident)
    })
    socket.on("incident:updated", (incident: Incident) => {
      onIncidentUpsertRef.current(incident)
    })
    socket.on(
      "incident:location-updated",
      (event: IncidentLocationUpdatedEvent) => {
        onIncidentLocationUpdatedRef.current?.(event)
      }
    )
    socket.on("responder:updated", (responder: ResponderUnit) => {
      onResponderUpsertRef.current(responder)
    })
    socket.on("dispatch:assigned", (assignment: DispatchAssignment) => {
      onAssignmentAppendedRef.current?.(assignment)
    })
    socket.on("dispatch:status-changed", (assignment: DispatchAssignment) => {
      onAssignmentAppendedRef.current?.(assignment)
    })

    return () => {
      socket.disconnect()
    }
  }, [])

  return { socketConnected }
}
