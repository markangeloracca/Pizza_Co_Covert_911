import { formatDurationMs } from "./archiveUtils"
import type { ArchiveStats } from "./types"

interface ArchiveKpiStripProps {
  stats: ArchiveStats
}

export function ArchiveKpiStrip({ stats }: ArchiveKpiStripProps) {
  return (
    <div className="grid grid-cols-2 gap-2.5 border-b border-border bg-muted/15 px-5 py-3 sm:grid-cols-5">
      <div className="rounded-xl border border-border/80 bg-background/70 px-3 py-2">
        <p className="text-[11px] font-medium text-muted-foreground">
          Total Archived
        </p>
        <p className="mt-0.5 font-mono text-lg font-bold text-foreground">
          {stats.total}
        </p>
      </div>
      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-3 py-2">
        <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
          Responder Completed
        </p>
        <p className="mt-0.5 font-mono text-lg font-bold text-emerald-700 dark:text-emerald-300">
          {stats.completedCount}
        </p>
      </div>
      <div className="rounded-xl border border-amber-500/25 bg-amber-500/8 px-3 py-2">
        <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
          Verified Cancelled (PIN)
        </p>
        <p className="mt-0.5 font-mono text-lg font-bold text-amber-700 dark:text-amber-300">
          {stats.cancelledCount}
        </p>
      </div>
      <div className="rounded-xl border border-red-500/25 bg-red-500/8 px-3 py-2">
        <p className="text-[11px] font-medium text-red-700 dark:text-red-300">
          Duress 9999 Cases
        </p>
        <p className="mt-0.5 font-mono text-lg font-bold text-red-700 dark:text-red-300">
          {stats.duressCount}
        </p>
      </div>
      <div className="col-span-2 rounded-xl border border-border/80 bg-background/70 px-3 py-2 sm:col-span-1">
        <p className="text-[11px] font-medium text-muted-foreground">
          Mean Resolution Time
        </p>
        <p className="mt-0.5 font-mono text-lg font-bold text-foreground">
          {formatDurationMs(stats.avgDurationMs)}
        </p>
      </div>
    </div>
  )
}
