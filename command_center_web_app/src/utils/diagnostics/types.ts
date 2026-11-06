import type {
  Incident,
  IncidentCategory,
  ResponderUnit,
  SuspectStatus,
  TriageOverrideRequest,
} from "@/types"

export interface StandbyResponderSpec {
  responderId: string
  callsign: string
  lat: number
  lng: number
}

export interface NeedsReviewDiagnosticItem {
  id: string
  severity: "critical" | "warning" | "info"
  title: string
  whyItNeedsReview: string
  recommendedFixSummary: string
  actionButtonLabel: string
  masterNoteSummary?: string
  triagePatch?: TriageOverrideRequest
  assignResponderId?: string
  activateStandbyResponder?: StandbyResponderSpec
}

export interface NeedsReviewAnalysis {
  needsReview: boolean
  shortQueueReason: string | null
  diagnostics: NeedsReviewDiagnosticItem[]
  masterFixPatch: TriageOverrideRequest
}

export interface RankedResponderCandidate {
  unit: ResponderUnit
  distanceKm: number
}

export interface DiagnosticContext {
  incident: Incident
  responders: ResponderUnit[]
  responderById: Map<string, ResponderUnit>
  availableUnits: RankedResponderCandidate[]
  nonDeclinedAvailable: RankedResponderCandidate[]
}

export type DiagnosticRule = (
  ctx: DiagnosticContext
) => NeedsReviewDiagnosticItem | null

export interface CategoryInferenceResult {
  category: IncidentCategory
  rationale: string
}

export interface SuspectInferenceResult {
  suspectStatus: SuspectStatus
  rationale: string
}
