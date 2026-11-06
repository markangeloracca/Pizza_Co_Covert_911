import type { RefObject } from "react"
import type { DrivingRoute } from "@/services/routing"
import type { Incident, IncidentCategory, ResponderUnit } from "@/types"

export type QueueFilterMode =
  | "ALL_ACTIVE"
  | "NEEDS_REVIEW"
  | "P1_CRITICAL"
  | "AWAITING"
  | "RESOLVED"

export interface IncidentQueuePanelProps {
  incidents: Incident[]
  responders: ResponderUnit[]
  routesByIncidentId?: Record<string, DrivingRoute>
  query: string
  onQueryChange: (q: string) => void
  filterMode: QueueFilterMode
  onFilterModeChange: (mode: QueueFilterMode) => void
  categoryFilter: IncidentCategory | null
  onCategoryFilterChange: (cat: IncidentCategory | null) => void
  highlightedId: string | null
  onHighlight: (id: string | null) => void
  onSelect: (id: string) => void
  inputRef: RefObject<HTMLInputElement | null>
  onCollapse: () => void
  panelId: string
  needsReviewCount: number
  p1Count: number
}

export const FILTER_CHIPS: { id: QueueFilterMode; label: string }[] = [
  { id: "ALL_ACTIVE", label: "Active Queue" },
  { id: "P1_CRITICAL", label: "P1 Critical" },
  { id: "NEEDS_REVIEW", label: "Needs Review" },
  { id: "AWAITING", label: "Awaiting Unit" },
  { id: "RESOLVED", label: "Resolved" },
]
