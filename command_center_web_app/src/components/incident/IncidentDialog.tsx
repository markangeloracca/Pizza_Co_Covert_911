import { X } from "lucide-react"
import {
  DuressEscalationAlert,
  IncidentDialogHeader,
  IncidentResponseTimeline,
  IncidentTacticalAndSubjectGrid,
  NeedsReviewDiagnosticsPanel,
  ResponderDispatchSection,
  TriageOverrideForm,
  UnrecognizedMenuAlert,
  useIncidentDialogState,
  type IncidentDialogProps,
} from "@/components/incident/dialog"

export type { IncidentDialogProps }

export function IncidentDialog({
  incident,
  responders,
  assignments,
  route,
  traversedTrail,
  onFrameRouteOnMap,
  onClose,
  onManualAssign,
  onTriageOverride,
  onActivateAndAssignResponder,
}: IncidentDialogProps) {
  const {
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
  } = useIncidentDialogState({
    incident,
    responders,
    onClose,
    onManualAssign,
    onTriageOverride,
    onActivateAndAssignResponder,
  })

  if (!incident) return null

  const isDuress =
    incident.latestReportStatus === "COERCION_DURESS_ESCALATION" ||
    incident.tacticalFlags.includes("COERCION_DURESS_ALERT")

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="incident-dialog-title"
      onClick={onClose}
    >
      <article
        className="relative max-h-[calc(100dvh-2rem)] w-full max-w-3xl overflow-y-auto rounded-2xl border border-border bg-card text-card-foreground shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close incident dialog"
          className="absolute top-4 right-4 z-10 flex size-9 items-center justify-center rounded-full border border-border bg-muted/80 text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <X className="size-4" aria-hidden />
        </button>

        <div className="space-y-6 p-6 sm:p-8">
          {isDuress && (
            <DuressEscalationAlert sourceOrderId={incident.sourceOrderId} />
          )}

          <IncidentDialogHeader incident={incident} />

          {reviewAnalysis && (
            <NeedsReviewDiagnosticsPanel
              analysis={reviewAnalysis}
              submitting={submitting}
              onApplyDiagnosticFix={handleApplyDiagnosticFix}
              onResolveAllReviewIssues={handleResolveAllReviewIssues}
            />
          )}

          <UnrecognizedMenuAlert codes={incident.unrecognized} />

          <IncidentTacticalAndSubjectGrid incident={incident} />

          <IncidentResponseTimeline
            incident={incident}
            assignments={assignments}
            responders={responders}
          />

          <div className="grid gap-6 border-t border-border pt-6 sm:grid-cols-2">
            <ResponderDispatchSection
              incident={incident}
              respondersWithDistance={respondersWithDistance}
              route={route}
              traversedTrail={traversedTrail}
              submitting={submitting}
              onFrameRouteOnMap={onFrameRouteOnMap}
              onManualAssign={onManualAssign}
            />

            <TriageOverrideForm
              category={category}
              onCategoryChange={setCategory}
              priority={priority}
              onPriorityChange={setPriority}
              suspectStatus={suspectStatus}
              onSuspectStatusChange={setSuspectStatus}
              operatorNotes={operatorNotes}
              onOperatorNotesChange={setOperatorNotes}
              clearReview={clearReview}
              onClearReviewChange={setClearReview}
              submitting={submitting}
              onSubmit={handleTriageSubmit}
            />
          </div>
        </div>
      </article>
    </div>
  )
}
