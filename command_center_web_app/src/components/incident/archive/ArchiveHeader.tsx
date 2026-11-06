import { Archive, PlusCircle, X } from "lucide-react"

interface ArchiveHeaderProps {
  totalArchivedCount: number
  onClose: () => void
  onSeedSampleArchivedIncidents?: () => void
}

export function ArchiveHeader({
  totalArchivedCount,
  onClose,
  onSeedSampleArchivedIncidents,
}: ArchiveHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/30 px-5 py-4">
      <div className="flex items-center gap-3">
        <div className="flex size-10 items-center justify-center rounded-xl bg-primary/15 text-primary ring-1 ring-primary/30">
          <Archive className="size-5" aria-hidden />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h2
              id="incident-archive-title"
              className="text-base font-bold tracking-tight text-foreground"
            >
              Incident Archive &amp; After-Action Review
            </h2>
            <span className="rounded-full bg-muted px-2.5 py-0.5 font-mono text-xs font-semibold text-muted-foreground">
              {totalArchivedCount} Archived
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Search, sort, and audit resolved responder interventions, duress
            escalations, and verified caller cancellations
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {onSeedSampleArchivedIncidents && (
          <button
            type="button"
            onClick={onSeedSampleArchivedIncidents}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-600 transition-colors hover:bg-amber-500/20 dark:text-amber-300"
            title="Populate sample completed & cancelled archived incidents for demonstration"
          >
            <PlusCircle className="size-3.5" aria-hidden />
            <span>Load Sample Archive Cases</span>
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Incident Archive"
          className="inline-flex size-9 items-center justify-center rounded-xl border border-border bg-background/80 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
    </header>
  )
}
