import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import type {
  ArchiveDispositionFilter,
  ArchiveSortOrder,
  DispatchAssignment,
  Incident,
  IncidentCategory,
  ResponderUnit,
} from "@/types"
import {
  buildAfterActionJsonPayload,
  buildIncidentAuditTimeline,
  computeArchiveStats,
  filterAndSortArchivedIncidents,
  formatAfterActionTextReport,
} from "./archiveUtils"

interface UseIncidentArchiveOptions {
  open: boolean
  onClose: () => void
  incidents: Incident[]
  responders: ResponderUnit[]
  assignments: DispatchAssignment[]
  onAppendAfterActionNote: (
    incidentId: string,
    operatorNotes: string
  ) => Promise<void>
}

export function useIncidentArchive({
  open,
  onClose,
  incidents,
  responders,
  assignments,
  onAppendAfterActionNote,
}: UseIncidentArchiveOptions) {
  const [searchQuery, setSearchQuery] = useState("")
  const [dispositionFilter, setDispositionFilter] =
    useState<ArchiveDispositionFilter>("ALL_ARCHIVED")
  const [categoryFilter, setCategoryFilter] =
    useState<IncidentCategory | "ALL">("ALL")
  const [sortOrder, setSortOrder] =
    useState<ArchiveSortOrder>("RESOLVED_NEWEST")
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(
    null
  )
  const [afterActionNote, setAfterActionNote] = useState("")
  const [submittingNote, setSubmittingNote] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const responderById = useMemo(
    () => new Map(responders.map((r) => [r.responderId, r])),
    [responders]
  )

  const archivedIncidents = useMemo(
    () => incidents.filter((inc) => inc.state === "RESOLVED"),
    [incidents]
  )

  const archiveStats = useMemo(
    () => computeArchiveStats(archivedIncidents),
    [archivedIncidents]
  )

  const filteredArchived = useMemo(
    () =>
      filterAndSortArchivedIncidents(
        archivedIncidents,
        {
          searchQuery,
          dispositionFilter,
          categoryFilter,
          sortOrder,
        },
        responderById
      ),
    [
      archivedIncidents,
      searchQuery,
      dispositionFilter,
      categoryFilter,
      sortOrder,
      responderById,
    ]
  )

  const selectedIncident = useMemo(() => {
    if (!filteredArchived.length) return null
    if (selectedIncidentId) {
      const found = filteredArchived.find(
        (inc) => inc.incidentId === selectedIncidentId
      )
      if (found) return found
    }
    return filteredArchived[0]
  }, [filteredArchived, selectedIncidentId])

  const selectedTimeline = useMemo(() => {
    if (!selectedIncident) return []
    return buildIncidentAuditTimeline(
      selectedIncident,
      assignments,
      responderById
    )
  }, [selectedIncident, assignments, responderById])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [open, onClose])

  const resetFilters = useCallback(() => {
    setSearchQuery("")
    setDispositionFilter("ALL_ARCHIVED")
    setCategoryFilter("ALL")
  }, [])

  const submitAfterActionNote = useCallback(async () => {
    if (!selectedIncident || !afterActionNote.trim()) return
    setSubmittingNote(true)
    try {
      await onAppendAfterActionNote(
        selectedIncident.incidentId,
        afterActionNote.trim()
      )
      setAfterActionNote("")
    } finally {
      setSubmittingNote(false)
    }
  }, [selectedIncident, afterActionNote, onAppendAfterActionNote])

  const copySummaryToClipboard = useCallback(
    async (inc: Incident) => {
      const summaryText = formatAfterActionTextReport(inc, responderById)
      try {
        await navigator.clipboard.writeText(summaryText)
        setCopiedId(inc.incidentId)
        toast.success(`Copied after-action summary for ${inc.incidentId}`)
        setTimeout(() => setCopiedId(null), 2000)
      } catch {
        toast.error("Unable to copy to clipboard")
      }
    },
    [responderById]
  )

  const downloadJsonReport = useCallback(
    (inc: Incident) => {
      const reportPayload = buildAfterActionJsonPayload(inc, selectedTimeline)
      const blob = new Blob([JSON.stringify(reportPayload, null, 2)], {
        type: "application/json",
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `after-action-${inc.incidentId}.json`
      a.click()
      URL.revokeObjectURL(url)
      toast.success(`Exported ${inc.incidentId} after-action JSON report`)
    },
    [selectedTimeline]
  )

  return {
    searchQuery,
    setSearchQuery,
    dispositionFilter,
    setDispositionFilter,
    categoryFilter,
    setCategoryFilter,
    sortOrder,
    setSortOrder,
    resetFilters,
    responderById,
    archiveStats,
    filteredArchived,
    selectedIncident,
    setSelectedIncidentId,
    selectedTimeline,
    afterActionNote,
    setAfterActionNote,
    submittingNote,
    submitAfterActionNote,
    copiedId,
    copySummaryToClipboard,
    downloadJsonReport,
  }
}
