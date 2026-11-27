import { motion } from "framer-motion"
import { ShieldAlert } from "lucide-react"

interface CollapsedQueuePillProps {
  panelId: string
  incidentCount: number
  p1Count: number
  onExpand: () => void
}

/** Stands in for the incident queue panel while it is collapsed. */
export function CollapsedQueuePill({
  panelId,
  incidentCount,
  p1Count,
  onExpand,
}: CollapsedQueuePillProps) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -16 }}
      className="pointer-events-auto absolute top-4 left-4 z-20"
    >
      <button
        type="button"
        onClick={onExpand}
        aria-expanded={false}
        aria-controls={panelId}
        className="flex items-center gap-2.5 rounded-2xl border border-border bg-card/92 px-3.5 py-2.5 text-xs font-semibold text-foreground shadow-xl backdrop-blur-xl transition-colors hover:border-primary/40"
      >
        <ShieldAlert className="size-4 text-red-500" />
        <span>Tactical Queue ({incidentCount})</span>
        {p1Count > 0 && (
          <span className="rounded-md bg-red-500/15 px-1.5 py-0.5 text-[10px] font-bold text-red-600 dark:text-red-400">
            {p1Count} P1
          </span>
        )}
        <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
          /
        </kbd>
      </button>
    </motion.div>
  )
}
