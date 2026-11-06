import type {
  ArchiveDispositionFilter,
  ArchiveSortOrder,
  DispatchAssignment,
  Incident,
  IncidentCategory,
  ResponderUnit,
} from "@/types"

export type IncidentDisposition =
  | "DURESS_RESOLVED"
  | "CANCELLED"
  | "COMPLETED"

export interface IncidentArchiveDialogProps {
  open: boolean
  onClose: () => void
  incidents: Incident[]
  responders: ResponderUnit[]
  assignments: DispatchAssignment[]
  onLocateIncidentOnMap: (incident: Incident) => void
  onAppendAfterActionNote: (
    incidentId: string,
    operatorNotes: string
  ) => Promise<void>
  onSeedSampleArchivedIncidents?: () => void
}

export interface ArchiveStats {
  total: number
  completedCount: number
  cancelledCount: number
  duressCount: number
  avgDurationMs: number | null
}

export interface TimelineAuditEvent {
  id: string
  timestamp: string
  title: string
  detail: string
  tone: "critical" | "info" | "success" | "warning" | "neutral"
}

export interface LifecycleStageItem {
  label: string
  time: string | null
  delta: string
}

export interface ArchiveFilterState {
  searchQuery: string
  dispositionFilter: ArchiveDispositionFilter
  categoryFilter: IncidentCategory | "ALL"
  sortOrder: ArchiveSortOrder
}

export const DISPOSITION_CHIPS: {
  id: ArchiveDispositionFilter
  label: string
}[] = [
  { id: "ALL_ARCHIVED", label: "All Archived" },
  { id: "COMPLETED", label: "Responder Completed" },
  { id: "CANCELLED", label: "Cancelled (Safe PIN)" },
  { id: "DURESS_9999", label: "Duress 9999" },
  { id: "P1_CRITICAL", label: "P1 Critical" },
]

export const SORT_OPTIONS: { id: ArchiveSortOrder; label: string }[] = [
  { id: "RESOLVED_NEWEST", label: "Recently Closed (Newest First)" },
  { id: "RESOLVED_OLDEST", label: "Oldest Closed First" },
  { id: "CREATED_NEWEST", label: "Recently Reported (Created Newest)" },
  { id: "PRIORITY_HIGHEST", label: "Highest Severity / Priority First" },
  { id: "DURATION_LONGEST", label: "Longest Resolution Duration" },
  { id: "DURATION_SHORTEST", label: "Fastest Resolution Duration" },
]
