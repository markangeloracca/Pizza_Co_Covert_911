export type IncidentCategory =
  | "MEDICAL_EMERGENCY"
  | "DOMESTIC_DISTURBANCE"
  | "VIOLENT_ASSAULT"
  | "UNLAWFUL_CONFINEMENT_OR_STALKING"
  | "UNCLASSIFIED_SILENT_ALARM"

export type PriorityLevel =
  | "PRIORITY_1_CRITICAL_IMMEDIATE"
  | "PRIORITY_2_URGENT"
  | "PRIORITY_3_LOW"

export type SuspectStatus =
  | "SUSPECT_FLED_SCENE"
  | "SUSPECT_ON_SCENE_UNARMED"
  | "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER"
  | "UNKNOWN"

export type IncidentState =
  | "NEW"
  | "TRIAGED"
  | "NEEDS_REVIEW"
  | "AWAITING_RESPONDER"
  | "DISPATCHED"
  | "ACCEPTED"
  | "EN_ROUTE"
  | "ON_SCENE"
  | "RESOLVED"

export type IncidentStatus =
  | "NEW_REPORT"
  | "SITUATION_UPDATE"
  | "CANCELLATION_REQUESTED"
  | "COERCION_DURESS_ESCALATION"

export type ResponderState =
  | "AVAILABLE"
  | "RESERVED"
  | "BUSY"
  | "OFF_DUTY"
  /** On duty but asked for a mid-call transfer; not dispatchable until it clears. */
  | "UNAVAILABLE"

export type ArchiveDispositionFilter =
  | "ALL_ARCHIVED"
  | "COMPLETED"
  | "CANCELLED"
  | "DURESS_9999"
  | "P1_CRITICAL"

export type ArchiveSortOrder =
  | "RESOLVED_NEWEST"
  | "RESOLVED_OLDEST"
  | "CREATED_NEWEST"
  | "PRIORITY_HIGHEST"
  | "DURATION_LONGEST"
  | "DURATION_SHORTEST"

export interface Coordinates {
  lat: number
  lng: number
  accuracyMeters?: number | null
  capturedAt?: string | null
}

export interface LocationBreadcrumb {
  lat: number
  lng: number
  accuracyMeters?: number | null
  capturedAt?: string | null
}

export interface IncidentLocationUpdatedEvent {
  incidentId: string
  victimId: string
  sourceOrderId: string
  coordinates: Coordinates
  locationHistory: LocationBreadcrumb[]
  updatedAt: string
}

export interface EmergencyContact {
  name: string
  phone: string
  relationship: string
}

export interface Incident {
  incidentId: string
  sourceOrderId: string
  victimId: string
  victimName: string
  victimPhone: string
  homeAddress: string
  emergencyContact: EmergencyContact | null
  incidentCategory: IncidentCategory
  priorityLevel: PriorityLevel
  suspectStatus: SuspectStatus
  tacticalFlags: string[]
  unrecognized: string[]
  coordinates: Coordinates | null
  fullAddress: string
  covertNotesHistory: string[]
  latestReportStatus: IncidentStatus
  state: IncidentState
  needsOperatorReview: boolean
  assignedResponderId: string | null
  declinedResponderIds: string[]
  createdAt: string
  updatedAt: string
  dispatchedAt: string | null
  acceptedAt: string | null
  enRouteAt: string | null
  onSceneAt: string | null
  resolvedAt: string | null
  locationHistory?: LocationBreadcrumb[]
}

export interface ResponderUnit {
  responderId: string
  callsign: string
  state: ResponderState
  lat: number | null
  lng: number | null
  assignedIncidentId: string | null
  updatedAt: string
  /** Last time the unit's device was heard from (presence heartbeat or status update). */
  lastSeenAt?: string | null
  /** Why the unit is UNAVAILABLE, as the responder reported it. */
  unavailableReason?: string | null
  /** When an UNAVAILABLE unit becomes dispatchable again on its own. */
  unavailableUntil?: string | null
}

export interface DispatchAssignment {
  assignmentId: string
  incidentId: string
  orderId: string
  responderId: string
  priorityLevel: PriorityLevel
  incidentCategory: IncidentCategory
  status: string
  reason: string | null
  distanceKm: number | null
  assignedAt: string
  updatedAt: string
}

export interface TriageOverrideRequest {
  incidentCategory?: IncidentCategory
  priorityLevel?: PriorityLevel
  suspectStatus?: SuspectStatus
  operatorNotes?: string
  clearOperatorReview?: boolean
  resetDeclinedResponders?: boolean
}

export interface SimulateIncidentRequest {
  incidentId?: string
  sourceOrderId?: string
  victimId?: string
  victimName?: string
  victimPhone?: string
  homeAddress?: string
  emergencyContact?: EmergencyContact | null
  incidentCategory?: IncidentCategory
  priorityLevel?: PriorityLevel
  suspectStatus?: SuspectStatus
  tacticalFlags?: string[]
  unrecognized?: string[]
  coordinates?: Coordinates
  fullAddress?: string
  rawCovertNotes?: string
  incidentStatus?: IncidentStatus
}

export interface OperatorSession {
  username: string
  fullName: string
  consoleId: string
  shift: string
  accessToken: string | null
  mode: "keycloak" | "local-ops"
}

export const INCIDENT_CATEGORIES: IncidentCategory[] = [
  "VIOLENT_ASSAULT",
  "DOMESTIC_DISTURBANCE",
  "MEDICAL_EMERGENCY",
  "UNLAWFUL_CONFINEMENT_OR_STALKING",
  "UNCLASSIFIED_SILENT_ALARM",
]

export const PRIORITY_LEVELS: PriorityLevel[] = [
  "PRIORITY_1_CRITICAL_IMMEDIATE",
  "PRIORITY_2_URGENT",
  "PRIORITY_3_LOW",
]

export const SUSPECT_STATUSES: SuspectStatus[] = [
  "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER",
  "SUSPECT_ON_SCENE_UNARMED",
  "SUSPECT_FLED_SCENE",
  "UNKNOWN",
]

export const CATEGORY_LABELS: Record<
  IncidentCategory,
  { label: string; shortLabel: string; pizzaCode: string }
> = {
  VIOLENT_ASSAULT: {
    label: "Violent Assault",
    shortLabel: "Assault",
    pizzaCode: "SUPREME_SPECIAL",
  },
  DOMESTIC_DISTURBANCE: {
    label: "Domestic Disturbance",
    shortLabel: "Domestic",
    pizzaCode: "PEPPERONI_FEAST",
  },
  MEDICAL_EMERGENCY: {
    label: "Medical Emergency",
    shortLabel: "Medical",
    pizzaCode: "CHEESE_CLASSIC",
  },
  UNLAWFUL_CONFINEMENT_OR_STALKING: {
    label: "Unlawful Confinement / Stalking",
    shortLabel: "Confinement",
    pizzaCode: "VEGGIE_DELIGHT",
  },
  UNCLASSIFIED_SILENT_ALARM: {
    label: "Unclassified Silent Alarm",
    shortLabel: "Unclassified",
    pizzaCode: "UNKNOWN_ITEM",
  },
}

export const PRIORITY_META: Record<
  PriorityLevel,
  { label: string; shortLabel: string; sizeCode: string; badgeClass: string }
> = {
  PRIORITY_1_CRITICAL_IMMEDIATE: {
    label: "Priority 1 — Critical Immediate",
    shortLabel: "P1 Critical",
    sizeCode: "LARGE",
    badgeClass:
      "bg-red-500/15 text-red-700 dark:text-red-300 ring-1 ring-red-500/30",
  },
  PRIORITY_2_URGENT: {
    label: "Priority 2 — Urgent",
    shortLabel: "P2 Urgent",
    sizeCode: "MEDIUM",
    badgeClass:
      "bg-amber-500/15 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/30",
  },
  PRIORITY_3_LOW: {
    label: "Priority 3 — Low / Non-Life-Threatening",
    shortLabel: "P3 Low",
    sizeCode: "PERSONAL",
    badgeCode: "PERSONAL",
    badgeClass:
      "bg-blue-500/15 text-blue-700 dark:text-blue-300 ring-1 ring-blue-500/30",
  } as { label: string; shortLabel: string; sizeCode: string; badgeClass: string },
}

export const SUSPECT_META: Record<SuspectStatus, { label: string; crustCode: string }> = {
  SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER: {
    label: "Suspect On Scene — Armed / Imminent Danger",
    crustCode: "STUFFED",
  },
  SUSPECT_ON_SCENE_UNARMED: {
    label: "Suspect On Scene — Unarmed",
    crustCode: "REGULAR",
  },
  SUSPECT_FLED_SCENE: {
    label: "Suspect Fled Scene",
    crustCode: "THIN",
  },
  UNKNOWN: {
    label: "Suspect Status Unknown",
    crustCode: "*",
  },
}

export const TACTICAL_FLAG_META: Record<
  string,
  { label: string; covertSource: string; critical?: boolean }
> = {
  COERCION_DURESS_ALERT: {
    label: "DURESS PIN 9999 — Coerced Cancellation",
    covertSource: "Cancel Code 9999",
    critical: true,
  },
  SILENT_APPROACH_NO_SIRENS: {
    label: "Silent Approach (No Sirens)",
    covertSource: "Creamy Garlic Dip",
    critical: true,
  },
  PARAMEDIC_CODE_BLUE: {
    label: "Paramedic Code Blue",
    covertSource: "Ranch Dip",
    critical: true,
  },
  INDICATOR_NOT_MOVING: {
    label: "Person Not Moving",
    covertSource: "Item Add-on: Veggies",
    critical: true,
  },
  INDICATOR_BLEEDING: {
    label: "Active Bleeding",
    covertSource: "Item Extra: Ketchup",
    critical: true,
  },
  MULTIPLE_VICTIMS: {
    label: "Multiple Victims",
    covertSource: "2L Coca-Cola",
  },
  CHILDREN_PRESENT_IN_RESIDENCE: {
    label: "Children Present in Residence",
    covertSource: "Extra Napkins",
  },
  STAGE_EMS_NEARBY: {
    label: "Stage EMS Nearby",
    covertSource: "2L Sprite",
  },
}
