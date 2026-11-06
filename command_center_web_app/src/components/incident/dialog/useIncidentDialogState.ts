import { useEffect, useMemo, useState, type FormEvent } from "react"
import { haversineDistanceKm } from "@/services/api"
import type {
  Incident,
  IncidentCategory,
  PriorityLevel,
  ResponderUnit,
  SuspectStatus,
  TriageOverrideRequest,
} from "@/types"
import {
  analyzeNeedsReview,
  type NeedsReviewDiagnosticItem,
} from "@/utils/needsReviewDiagnostics"
import type { ResponderDistanceItem } from "./types"

interface UseIncidentDialogStateOptions {
  incident: Incident | null
  responders: ResponderUnit[]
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

export function useIncidentDialogState({
  incident,
  responders,
  onClose,
  onManualAssign,
  onTriageOverride,
  onActivateAndAssignResponder,
}: UseIncidentDialogStateOptions) {
  const [category, setCategory] = useState<IncidentCategory>("VIOLENT_ASSAULT")
  const [priority, setPriority] = useState<PriorityLevel>(
    "PRIORITY_1_CRITICAL_IMMEDIATE"
  )
  const [suspectStatus, setSuspectStatus] = useState<SuspectStatus>("UNKNOWN")
  const [operatorNotes, setOperatorNotes] = useState("")
  const [clearReview, setClearReview] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  const currentIncidentId = incident?.incidentId ?? null

  useEffect(() => {
    if (!incident) return
    setCategory(incident.incidentCategory)
    setPriority(incident.priorityLevel)
    setSuspectStatus(incident.suspectStatus)
    setOperatorNotes("")
    setClearReview(
      incident.needsOperatorReview || incident.state === "NEEDS_REVIEW"
    )
    // Only reset form state when switching to a different incidentId (not on 5s GPS ticks)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentIncidentId])

  useEffect(() => {
    if (!incident) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [incident, onClose])

  const respondersWithDistance: ResponderDistanceItem[] = useMemo(() => {
    if (!incident) return []
    return responders
      .map((r) => {
        const dist =
          incident.coordinates && r.lat !== null && r.lng !== null
            ? haversineDistanceKm(
                incident.coordinates.lat,
                incident.coordinates.lng,
                r.lat,
                r.lng
              )
            : null
        return { unit: r, distanceKm: dist }
      })
      .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999))
  }, [incident, responders])

  const reviewAnalysis = useMemo(
    () => (incident ? analyzeNeedsReview(incident, responders) : null),
    [incident, responders]
  )

  const handleApplyDiagnosticFix = async (item: NeedsReviewDiagnosticItem) => {
    if (!incident) return
    setSubmitting(true)
    try {
      if (item.triagePatch) {
        if (item.triagePatch.incidentCategory) {
          setCategory(item.triagePatch.incidentCategory)
        }
        if (item.triagePatch.priorityLevel) {
          setPriority(item.triagePatch.priorityLevel)
        }
        if (item.triagePatch.suspectStatus) {
          setSuspectStatus(item.triagePatch.suspectStatus)
        }
        await onTriageOverride(incident.incidentId, item.triagePatch)
      }
      if (item.activateStandbyResponder && onActivateAndAssignResponder) {
        await onActivateAndAssignResponder(
          incident.incidentId,
          item.activateStandbyResponder
        )
      } else if (item.assignResponderId) {
        await onManualAssign(incident.incidentId, item.assignResponderId)
      }
      setClearReview(false)
    } finally {
      setSubmitting(false)
    }
  }

  const handleResolveAllReviewIssues = async () => {
    if (!incident || !reviewAnalysis) return
    setSubmitting(true)
    try {
      const patch = reviewAnalysis.masterFixPatch
      if (patch.incidentCategory) setCategory(patch.incidentCategory)
      if (patch.priorityLevel) setPriority(patch.priorityLevel)
      if (patch.suspectStatus) setSuspectStatus(patch.suspectStatus)
      await onTriageOverride(incident.incidentId, patch)

      const standbyItem = reviewAnalysis.diagnostics.find(
        (d) => d.activateStandbyResponder
      )
      const assignItem = reviewAnalysis.diagnostics.find(
        (d) => d.assignResponderId
      )
      if (
        standbyItem?.activateStandbyResponder &&
        onActivateAndAssignResponder
      ) {
        await onActivateAndAssignResponder(
          incident.incidentId,
          standbyItem.activateStandbyResponder
        )
      } else if (
        assignItem?.assignResponderId &&
        !incident.assignedResponderId
      ) {
        await onManualAssign(incident.incidentId, assignItem.assignResponderId)
      }
      setClearReview(false)
    } finally {
      setSubmitting(false)
    }
  }

  const handleTriageSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!incident) return
    setSubmitting(true)
    try {
      await onTriageOverride(incident.incidentId, {
        incidentCategory: category,
        priorityLevel: priority,
        suspectStatus,
        operatorNotes: operatorNotes.trim() || undefined,
        ...(clearReview ? { clearOperatorReview: true } : {}),
      })
      setOperatorNotes("")
      if (clearReview) {
        setClearReview(false)
      }
    } finally {
      setSubmitting(false)
    }
  }

  return {
    category,
    setCategory,
    priority,
    setPriority,
    suspectStatus,
    setSuspectStatus,
    operatorNotes,
    setOperatorNotes,
    clearReview,
    setClearReview,
    submitting,
    respondersWithDistance,
    reviewAnalysis,
    handleApplyDiagnosticFix,
    handleResolveAllReviewIssues,
    handleTriageSubmit,
  }
}
