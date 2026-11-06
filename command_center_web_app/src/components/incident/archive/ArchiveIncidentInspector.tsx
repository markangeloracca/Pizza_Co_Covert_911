import { FileText } from "lucide-react"
import type { Incident } from "@/types"
import { ArchiveAfterActionNotes } from "./ArchiveAfterActionNotes"
import { ArchiveAuditTimeline } from "./ArchiveAuditTimeline"
import { ArchiveDispositionBanner } from "./ArchiveDispositionBanner"
import { ArchiveInspectorHeader } from "./ArchiveInspectorHeader"
import { ArchiveIntelligenceGrid } from "./ArchiveIntelligenceGrid"
import { ArchiveSlaBreakdown } from "./ArchiveSlaBreakdown"
import type { TimelineAuditEvent } from "./types"

interface ArchiveIncidentInspectorProps {
  incident: Incident | null
  timeline: TimelineAuditEvent[]
  copiedId: string | null
  afterActionNote: string
  onAfterActionNoteChange: (val: string) => void
  submittingNote: boolean
  onSubmitAfterActionNote: () => Promise<void>
  onLocateIncidentOnMap: (incident: Incident) => void
  onCopySummary: (incident: Incident) => void
  onDownloadJson: (incident: Incident) => void
}

export function ArchiveIncidentInspector({
  incident,
  timeline,
  copiedId,
  afterActionNote,
  onAfterActionNoteChange,
  submittingNote,
  onSubmitAfterActionNote,
  onLocateIncidentOnMap,
  onCopySummary,
  onDownloadJson,
}: ArchiveIncidentInspectorProps) {
  return (
    <div
      aria-label="Archived Incident After-Action Inspector"
      className="flex min-h-0 flex-col overflow-y-auto p-5 lg:col-span-7"
    >
      {!incident ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-muted-foreground">
          <FileText className="size-8 opacity-40" aria-hidden />
          <p className="text-sm font-medium">
            Select an archived incident from the list to inspect its full
            timeline and after-action report.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <ArchiveDispositionBanner incident={incident} />

          <ArchiveInspectorHeader
            incident={incident}
            copiedId={copiedId}
            onLocateIncidentOnMap={onLocateIncidentOnMap}
            onCopySummary={onCopySummary}
            onDownloadJson={onDownloadJson}
          />

          <ArchiveSlaBreakdown incident={incident} />

          <ArchiveAuditTimeline events={timeline} />

          <ArchiveIntelligenceGrid incident={incident} />

          <ArchiveAfterActionNotes
            notes={incident.covertNotesHistory}
            draftNote={afterActionNote}
            onDraftNoteChange={onAfterActionNoteChange}
            submitting={submittingNote}
            onSubmitNote={onSubmitAfterActionNote}
          />
        </div>
      )}
    </div>
  )
}
