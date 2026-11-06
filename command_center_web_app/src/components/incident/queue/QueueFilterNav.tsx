import { CategoryIcon } from "@/components/incident/CategoryIcon"
import { CATEGORY_LABELS, type IncidentCategory } from "@/types"
import { FILTER_CHIPS, type QueueFilterMode } from "./types"

interface QueueFilterNavProps {
  filterMode: QueueFilterMode
  onFilterModeChange: (mode: QueueFilterMode) => void
  categoryFilter: IncidentCategory | null
  onCategoryFilterChange: (cat: IncidentCategory | null) => void
  needsReviewCount: number
}

export function QueueFilterNav({
  filterMode,
  onFilterModeChange,
  categoryFilter,
  onCategoryFilterChange,
  needsReviewCount,
}: QueueFilterNavProps) {
  return (
    <>
      {/* Filter Mode Chips */}
      <nav aria-label="Filter incidents by status" className="mt-3">
        <ul className="flex gap-1.5 overflow-x-auto px-4 pb-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {FILTER_CHIPS.map((chip) => {
            const selected = filterMode === chip.id
            const showBadge =
              chip.id === "NEEDS_REVIEW" && needsReviewCount > 0
            return (
              <li key={chip.id} className="shrink-0">
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onFilterModeChange(chip.id)}
                  className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                    selected
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-foreground/80 hover:border-foreground/30 hover:bg-muted/60"
                  }`}
                >
                  <span>{chip.label}</span>
                  {showBadge && (
                    <span className="rounded-full bg-amber-500/25 px-1.5 py-0.2 text-[10px] font-bold text-amber-600 dark:text-amber-300">
                      {needsReviewCount}
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      {/* Category Filter Pills */}
      <nav
        aria-label="Filter by decoded emergency category"
        className="border-b border-border"
      >
        <ul className="flex gap-1.5 overflow-x-auto px-4 pb-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {(Object.keys(CATEGORY_LABELS) as IncidentCategory[]).map((cat) => {
            const selected = categoryFilter === cat
            return (
              <li key={cat} className="shrink-0">
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    onCategoryFilterChange(selected ? null : cat)
                  }
                  className={`flex h-7 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
                    selected
                      ? "border-sky-500/50 bg-sky-500/15 text-sky-600 dark:text-sky-300"
                      : "border-border/70 bg-muted/40 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <CategoryIcon category={cat} className="size-3" />
                  <span>{CATEGORY_LABELS[cat].shortLabel}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </nav>
    </>
  )
}
