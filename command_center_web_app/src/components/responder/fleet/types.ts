import type {
  DispatchAssignment,
  Incident,
  ResponderState,
  ResponderUnit,
} from "@/types"

export interface ResponderFleetDrawerProps {
  open: boolean
  onClose: () => void
  responders: ResponderUnit[]
  assignments: DispatchAssignment[]
  incidents: Incident[]
  onFocusResponder: (responder: ResponderUnit) => void
  onOpenIncident: (incidentId: string) => void
}

export interface ResponderStateMeta {
  label: string
  color: string
}

export const FLEET_STATES: ResponderState[] = [
  "AVAILABLE",
  "RESERVED",
  "BUSY",
  "UNAVAILABLE",
  "OFF_DUTY",
]

export const RESPONDER_STATE_ORDER: Record<ResponderState, number> = {
  AVAILABLE: 0,
  RESERVED: 1,
  BUSY: 2,
  UNAVAILABLE: 3,
  OFF_DUTY: 4,
}

export const RESPONDER_STATE_CONFIG: Record<
  ResponderState,
  ResponderStateMeta
> = {
  AVAILABLE: { label: "Available", color: "#10b981" },
  RESERVED: { label: "Reserved", color: "#f59e0b" },
  BUSY: { label: "Busy / On Call", color: "#ef4444" },
  UNAVAILABLE: { label: "Unavailable", color: "#a855f7" },
  OFF_DUTY: { label: "Off Duty", color: "#64748b" },
}
