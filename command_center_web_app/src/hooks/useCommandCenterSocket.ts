import { useEffect, useState } from "react"
import { io, type Socket } from "socket.io-client"
import { getStoredOperatorSession } from "@/services/auth"
import type { DispatchAssignment, Incident, ResponderUnit } from "@/types"

interface UseCommandCenterSocketOptions {
  onIncidentUpsert: (incident: Incident) => void
  onResponderUpsert: (responder: ResponderUnit) => void
  onAssignmentAppended?: (assignment: DispatchAssignment) => void
}

export function useCommandCenterSocket({
  onIncidentUpsert,
  onResponderUpsert,
  onAssignmentAppended,
}: UseCommandCenterSocketOptions) {
  const [socketConnected, setSocketConnected] = useState(false)

  useEffect(() => {
    const socketUrl = import.meta.env.VITE_SOCKET_IO_URL || window.location.origin
    const session = getStoredOperatorSession()

    const socket: Socket = io(socketUrl, {
      path: "/socket.io",
      transports: ["websocket", "polling"],
      reconnectionAttempts: 5,
      reconnectionDelay: 3000,
      auth: session.accessToken ? { token: session.accessToken } : undefined,
    })

    socket.on("connect", () => setSocketConnected(true))
    socket.on("disconnect", () => setSocketConnected(false))
    socket.on("connect_error", () => setSocketConnected(false))

    socket.on("incident:created", (incident: Incident) => {
      onIncidentUpsert(incident)
    })
    socket.on("incident:updated", (incident: Incident) => {
      onIncidentUpsert(incident)
    })
    socket.on("responder:updated", (responder: ResponderUnit) => {
      onResponderUpsert(responder)
    })
    socket.on("dispatch:assigned", (assignment: DispatchAssignment) => {
      onAssignmentAppended?.(assignment)
    })

    return () => {
      socket.disconnect()
    }
  }, [onIncidentUpsert, onResponderUpsert, onAssignmentAppended])

  return { socketConnected }
}
