import { SearchX } from "lucide-react"

interface QueueEmptyStateProps {
  onResetFilters: () => void
}

export function QueueEmptyState({ onResetFilters }: QueueEmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <div className="flex size-11 items-center justify-center rounded-full bg-muted">
        <SearchX className="size-5 text-muted-foreground" aria-hidden />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-semibold text-foreground">
          No matching incidents in queue
        </p>
        <p className="text-xs text-muted-foreground">
          Try clearing filters or switching to Active Queue.
        </p>
      </div>
      <button
        type="button"
        onClick={onResetFilters}
        className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
      >
        Reset queue filters
      </button>
    </div>
  )
}
