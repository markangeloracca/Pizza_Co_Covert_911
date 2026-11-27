import { useCallback, useMemo, useState } from "react"
import type { QueueFilterMode } from "@/components/incident/IncidentQueuePanel"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import type { Incident, IncidentCategory } from "@/types"
import { buildIncidentQueue, countIncidents } from "../model"

const SEARCH_DEBOUNCE_MS = 160

/** The queue's search and filters, and the incidents they select. */
export function useIncidentQueue(incidents: Incident[]) {
  const [query, setQuery] = useState("")
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS)
  const [filterMode, setFilterMode] = useState<QueueFilterMode>("ALL_ACTIVE")
  const [categoryFilter, setCategoryFilter] = useState<IncidentCategory | null>(null)

  const visibleIncidents = useMemo(
    () => buildIncidentQueue(incidents, { query: debouncedQuery, filterMode, categoryFilter }),
    [incidents, debouncedQuery, filterMode, categoryFilter]
  )
  const counts = useMemo(() => countIncidents(incidents), [incidents])

  /** Switches to the Resolved tab with no other filter, so an archived incident is guaranteed to show. */
  const showAllResolved = useCallback(() => {
    setFilterMode("RESOLVED")
    setCategoryFilter(null)
    setQuery("")
  }, [])

  return {
    query,
    setQuery,
    filterMode,
    setFilterMode,
    categoryFilter,
    setCategoryFilter,
    visibleIncidents,
    counts,
    showAllResolved,
  }
}
