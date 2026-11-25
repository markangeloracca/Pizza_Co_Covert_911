import type { DrivingRoute } from "@/services/routing"
import type {
  DispatchAssignment,
  Incident,
  ResponderUnit,
  TriageOverrideRequest,
} from "@/types"

export interface IncidentDialogProps {
  incident: Incident | null
  responders: ResponderUnit[]
  /** Dispatch assignment log; drives the stacked response timeline. */
  assignments?: DispatchAssignment[]
  route?: DrivingRoute
  traversedTrail?: [number, number][]
  onFrameRouteOnMap?: (incidentId: string) => void
  onClose: () => void
  onManualAssign: (incidentId: string, responderId: string) => Promise<void>
  onTriageOverride: (
    incidentId: string,
    payload: TriageOverrideRequest
  ) => Promise<void>
  onActivateAndAssignResponder?: (
    incidentId: string,
    unit: { responderId: string; callsign: string; lat: number; lng: number }
  ) => Promise<void>
}

export interface ResponderDistanceItem {
  unit: ResponderUnit
  distanceKm: number | null
}
