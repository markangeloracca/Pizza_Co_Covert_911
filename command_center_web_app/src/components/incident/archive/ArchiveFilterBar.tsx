import { ArrowUpDown, Filter, Search, X } from "lucide-react"
import {
  CATEGORY_LABELS,
  INCIDENT_CATEGORIES,
  type ArchiveDispositionFilter,
  type ArchiveSortOrder,
  type IncidentCategory,
} from "@/types"
import { DISPOSITION_CHIPS, SORT_OPTIONS } from "./types"

interface ArchiveFilterBarProps {
  searchQuery: string
  onSearchQueryChange: (q: string) => void
  categoryFilter: IncidentCategory | "ALL"
  onCategoryFilterChange: (cat: IncidentCategory | "ALL") => void
  sortOrder: ArchiveSortOrder
  onSortOrderChange: (order: ArchiveSortOrder) => void
  dispositionFilter: ArchiveDispositionFilter
  onDispositionFilterChange: (disp: ArchiveDispositionFilter) => void
  filteredCount: number
  totalCount: number
}

export function ArchiveFilterBar({
  searchQuery,
  onSearchQueryChange,
  categoryFilter,
  onCategoryFilterChange,
  sortOrder,
  onSortOrderChange,
  dispositionFilter,
  onDispositionFilterChange,
  filteredCount,
  totalCount,
}: ArchiveFilterBarProps) {
  return (
    <div className="flex flex-col gap-2.5 border-b border-border bg-card px-5 py-3">
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Search Input */}
        <div className="relative min-w-[240px] flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Search archived incident ID, order ID, victim, phone, address, callsign, flag, or note…"
            aria-label="Search archived incidents"
            className="h-9 w-full rounded-xl border border-input bg-muted/50 pr-9 pl-9.5 text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-primary focus:bg-background [&::-webkit-search-cancel-button]:hidden"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchQueryChange("")}
              aria-label="Clear archive search"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          )}
        </div>

        {/* Category Filter Dropdown */}
        <div className="flex items-center gap-1.5">
          <Filter className="size-3.5 text-muted-foreground" aria-hidden />
          <select
            aria-label="Filter archive by incident category"
            value={categoryFilter}
            onChange={(e) =>
              onCategoryFilterChange(e.target.value as IncidentCategory | "ALL")
            }
            className="h-9 rounded-xl border border-input bg-background px-2.5 text-xs font-medium text-foreground"
          >
            <option value="ALL">All Categories</option>
            {INCIDENT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_LABELS[cat].label}
              </option>
            ))}
          </select>
        </div>

        {/* Sort Order Selector */}
        <div className="flex items-center gap-1.5">
          <ArrowUpDown className="size-3.5 text-muted-foreground" aria-hidden />
          <select
            aria-label="Sort archived incidents"
            value={sortOrder}
            onChange={(e) =>
              onSortOrderChange(e.target.value as ArchiveSortOrder)
            }
            className="h-9 rounded-xl border border-input bg-background px-2.5 text-xs font-medium text-foreground"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                Sort: {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Disposition Filter Chips */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter archived incidents by disposition"
        >
          {DISPOSITION_CHIPS.map((chip) => {
            const active = dispositionFilter === chip.id
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={active}
                onClick={() => onDispositionFilterChange(chip.id)}
                className={`h-7 rounded-full border px-3 text-xs font-medium transition-colors ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-muted/40 text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                }`}
              >
                {chip.label}
              </button>
            )
          })}
        </div>

        <span className="font-mono text-[11px] text-muted-foreground">
          Showing {filteredCount} of {totalCount} archived incident
          {totalCount === 1 ? "" : "s"}
        </span>
      </div>
    </div>
  )
}
