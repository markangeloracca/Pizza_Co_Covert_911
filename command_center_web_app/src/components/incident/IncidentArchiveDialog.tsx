import { AnimatePresence, motion } from "framer-motion"
import {
  ArchiveFilterBar,
  ArchiveHeader,
  ArchiveIncidentInspector,
  ArchiveIncidentList,
  ArchiveKpiStrip,
  useIncidentArchive,
  type IncidentArchiveDialogProps,
  type IncidentDisposition,
} from "@/components/incident/archive"

export type { IncidentArchiveDialogProps, IncidentDisposition }

export function IncidentArchiveDialog({
  open,
  onClose,
  incidents,
  responders,
  assignments,
  onLocateIncidentOnMap,
  onAppendAfterActionNote,
  onSeedSampleArchivedIncidents,
}: IncidentArchiveDialogProps) {
  const {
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
  } = useIncidentArchive({
    open,
    onClose,
    incidents,
    responders,
    assignments,
    onAppendAfterActionNote,
  })

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="incident-archive-title"
        >
          {/* Backdrop */}
          <motion.div
            key="archive-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
          />

          {/* Modal Container */}
          <motion.div
            key="archive-modal"
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 flex h-[90dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-2xl"
          >
            <ArchiveHeader
              totalArchivedCount={archiveStats.total}
              onClose={onClose}
              onSeedSampleArchivedIncidents={onSeedSampleArchivedIncidents}
            />

            <ArchiveKpiStrip stats={archiveStats} />

            <ArchiveFilterBar
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              categoryFilter={categoryFilter}
              onCategoryFilterChange={setCategoryFilter}
              sortOrder={sortOrder}
              onSortOrderChange={setSortOrder}
              dispositionFilter={dispositionFilter}
              onDispositionFilterChange={setDispositionFilter}
              filteredCount={filteredArchived.length}
              totalCount={archiveStats.total}
            />

            {/* Master-Detail Body */}
            <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-border overflow-hidden lg:grid-cols-12 lg:divide-x lg:divide-y-0">
              <ArchiveIncidentList
                incidents={filteredArchived}
                totalArchivedCount={archiveStats.total}
                selectedIncidentId={selectedIncident?.incidentId ?? null}
                responderById={responderById}
                onSelectIncident={setSelectedIncidentId}
                onResetFilters={resetFilters}
                onSeedSampleArchivedIncidents={onSeedSampleArchivedIncidents}
              />

              <ArchiveIncidentInspector
                incident={selectedIncident}
                timeline={selectedTimeline}
                copiedId={copiedId}
                afterActionNote={afterActionNote}
                onAfterActionNoteChange={setAfterActionNote}
                submittingNote={submittingNote}
                onSubmitAfterActionNote={submitAfterActionNote}
                onLocateIncidentOnMap={onLocateIncidentOnMap}
                onCopySummary={(inc) => void copySummaryToClipboard(inc)}
                onDownloadJson={downloadJsonReport}
              />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
