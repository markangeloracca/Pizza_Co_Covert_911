import { AnimatePresence, motion } from "framer-motion"
import {
  AlertTriangle,
  ChevronLeft,
  Flame,
  HeartPulse,
  Lock,
  Radio,
  Search,
  SearchX,
  ShieldAlert,
  Siren,
  X,
} from "lucide-react"
import { useId, useRef, useState, type KeyboardEvent, type RefObject } from "react"
import {
  CATEGORY_LABELS,
  PRIORITY_META,
  TACTICAL_FLAG_META,
  type Incident,
  type IncidentCategory,
  type PriorityLevel,
  type ResponderUnit,
} from "@/types"

export type QueueFilterMode = "ALL_ACTIVE" | "NEEDS_REVIEW" | "P1_CRITICAL" | "AWAITING" | "RESOLVED"

interface IncidentQueuePanelProps {
  incidents: Incident[]
  responders: ResponderUnit[]
  query: string
  onQueryChange: (q: string) => void
  filterMode: QueueFilterMode
  onFilterModeChange: (mode: QueueFilterMode) => void
  categoryFilter: IncidentCategory | null
  onCategoryFilterChange: (cat: IncidentCategory | null) => void
  highlightedId: string | null
  onHighlight: (id: string | null) => void
  onSelect: (id: string) => void
  inputRef: RefObject<HTMLInputElement | null>
  onCollapse: () => void
  panelId: string
  needsReviewCount: number
  p1Count: number
}

const FILTER_CHIPS: { id: QueueFilterMode; label: string }[] = [
  { id: "ALL_ACTIVE", label: "Active Queue" },
  { id: "P1_CRITICAL", label: "P1 Critical" },
  { id: "NEEDS_REVIEW", label: "Needs Review" },
  { id: "AWAITING", label: "Awaiting Unit" },
  { id: "RESOLVED", label: "Resolved" },
]

export function CategoryIcon({
  category,
  className = "size-4",
}: {
  category: IncidentCategory
  className?: string
}) {
  switch (category) {
    case "VIOLENT_ASSAULT":
      return <Siren className={className} aria-hidden />
    case "DOMESTIC_DISTURBANCE":
      return <ShieldAlert className={className} aria-hidden />
    case "MEDICAL_EMERGENCY":
      return <HeartPulse className={className} aria-hidden />
    case "UNLAWFUL_CONFINEMENT_OR_STALKING":
      return <Lock className={className} aria-hidden />
    default:
      return <AlertTriangle className={className} aria-hidden />
  }
}

export function IncidentQueuePanel(props: IncidentQueuePanelProps) {
  const {
    incidents,
    responders,
    query,
    onQueryChange,
    filterMode,
    onFilterModeChange,
    categoryFilter,
    onCategoryFilterChange,
    highlightedId,
    onHighlight,
    onSelect,
    inputRef,
    onCollapse,
    panelId,
    needsReviewCount,
    p1Count,
  } = props

  const listRef = useRef<HTMLUListElement>(null)
  const [activeIndex, setActiveIndex] = useState<number>(-1)
  const listId = useId()
  const statusId = useId()
  const responderById = new Map(responders.map((r) => [r.responderId, r]))

  function moveActive(next: number) {
    if (!incidents.length) return
    const i = (next + incidents.length) % incidents.length
    setActiveIndex(i)
    onHighlight(incidents[i].incidentId)
    const rows = listRef.current?.querySelectorAll<HTMLElement>("[data-incident-row]")
    rows?.[i]?.scrollIntoView({ block: "nearest" })
  }

  function onInputKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      moveActive(activeIndex + 1)
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      moveActive(activeIndex - 1)
    } else if (e.key === "Enter" && incidents.length) {
      e.preventDefault()
      onSelect(incidents[Math.max(activeIndex, 0)].incidentId)
    } else if (e.key === "Escape" && query) {
      e.preventDefault()
      onQueryChange("")
    }
  }

  const activeDescendant =
    activeIndex >= 0 && incidents[activeIndex]
      ? `${listId}-${incidents[activeIndex].incidentId}`
      : undefined

  return (
    <section
      id={panelId}
      aria-label="Decoded Emergency Incidents Queue"
      className="pointer-events-auto flex max-h-[62dvh] w-full flex-col overflow-hidden rounded-2xl border border-border bg-card/95 shadow-[0_1px_2px_0_rgb(0_0_0/0.05),0_8px_24px_-6px_rgb(0_0_0/0.18)] backdrop-blur-md md:max-h-[calc(100dvh-2rem)] md:w-[420px]"
    >
      <header className="flex items-center gap-3 pt-4 pr-3 pb-3 pl-5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="text-[clamp(1.05rem,1rem+0.3vw,1.2rem)] leading-tight font-semibold tracking-tight text-foreground">
              Pizza Co. Command Center
            </h1>
            {p1Count > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 text-[11px] font-semibold text-red-700 ring-1 ring-red-500/30 dark:text-red-300">
                <Flame className="size-3" aria-hidden />
                {p1Count} P1
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Calgary covert pizza order triage &amp; Haversine dispatch
          </p>
        </div>
        <button
          type="button"
          onClick={onCollapse}
          aria-controls={panelId}
          aria-expanded
          aria-label="Hide incident queue panel"
          title="Hide incident queue panel"
          className="flex size-10 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none active:scale-95"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </button>
      </header>

      {/* Search Combobox (/ shortcut) */}
      <div className="px-4">
        <div className="group relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-foreground"
            aria-hidden
          />
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-expanded={incidents.length > 0}
            aria-controls={listId}
            aria-activedescendant={activeDescendant}
            aria-autocomplete="list"
            aria-describedby={statusId}
            placeholder="Search victim, address, flag, callsign…"
            value={query}
            onChange={(e) => {
              onQueryChange(e.target.value)
              setActiveIndex(-1)
            }}
            onKeyDown={onInputKeyDown}
            maxLength={100}
            autoComplete="off"
            spellCheck={false}
            className="h-11 w-full rounded-xl border border-input bg-muted/60 pr-16 pl-10 text-sm text-foreground transition-[border-color,box-shadow,background-color] duration-150 outline-none placeholder:text-muted-foreground hover:border-foreground/30 focus-visible:border-ring focus-visible:bg-background focus-visible:ring-4 focus-visible:ring-ring/30 [&::-webkit-search-cancel-button]:hidden"
          />
          <div className="absolute top-1/2 right-2.5 flex -translate-y-1/2 items-center gap-1">
            {query ? (
              <button
                type="button"
                onClick={() => {
                  onQueryChange("")
                  inputRef.current?.focus()
                }}
                className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                aria-label="Clear search"
              >
                <X className="size-4" aria-hidden />
              </button>
            ) : (
              <kbd className="hidden rounded-md border border-border bg-card px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground sm:block">
                /
              </kbd>
            )}
          </div>
        </div>
      </div>

      {/* Filter Mode Chips */}
      <nav aria-label="Filter incidents by status" className="mt-3">
        <ul className="flex gap-1.5 overflow-x-auto px-4 pb-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {FILTER_CHIPS.map((chip) => {
            const selected = filterMode === chip.id
            const showBadge = chip.id === "NEEDS_REVIEW" && needsReviewCount > 0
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
      <nav aria-label="Filter by decoded emergency category" className="border-b border-border">
        <ul className="flex gap-1.5 overflow-x-auto px-4 pb-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {(Object.keys(CATEGORY_LABELS) as IncidentCategory[]).map((cat) => {
            const selected = categoryFilter === cat
            return (
              <li key={cat} className="shrink-0">
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onCategoryFilterChange(selected ? null : cat)}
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

      {/* Incident List */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <p id={statusId} className="sr-only" aria-live="polite">
          {`${incidents.length} incident${incidents.length === 1 ? "" : "s"} shown`}
        </p>

        {incidents.length === 0 ? (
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
              onClick={() => {
                onQueryChange("")
                onFilterModeChange("ALL_ACTIVE")
                onCategoryFilterChange(null)
              }}
              className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              Reset queue filters
            </button>
          </div>
        ) : (
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label="Decoded emergency incidents"
            className="space-y-1.5 p-2.5"
          >
            <AnimatePresence initial={false}>
              {incidents.map((inc, i) => {
                const isHighlighted = i === activeIndex || highlightedId === inc.incidentId
                const assignedUnit = inc.assignedResponderId
                  ? responderById.get(inc.assignedResponderId)
                  : undefined
                const isDuress =
                  inc.latestReportStatus === "COERCION_DURESS_ESCALATION" ||
                  inc.tacticalFlags.includes("COERCION_DURESS_ALERT")

                return (
                  <motion.li
                    key={inc.incidentId}
                    id={`${listId}-${inc.incidentId}`}
                    role="option"
                    aria-selected={isHighlighted}
                    data-incident-row
                    initial={{ opacity: 0, y: 6 }}
                    animate={{
                      opacity: 1,
                      y: 0,
                      transition: { delay: Math.min(i, 8) * 0.02, duration: 0.16 },
                    }}
                    exit={{ opacity: 0, transition: { duration: 0.1 } }}
                  >
                    <IncidentCardRow
                      incident={inc}
                      assignedUnit={assignedUnit}
                      active={isHighlighted}
                      isDuress={isDuress}
                      onSelect={() => onSelect(inc.incidentId)}
                      onHover={(on) => onHighlight(on ? inc.incidentId : null)}
                    />
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>
    </section>
  )
}

function IncidentCardRow({
  incident,
  assignedUnit,
  active,
  isDuress,
  onSelect,
  onHover,
}: {
  incident: Incident
  assignedUnit?: ResponderUnit
  active: boolean
  isDuress: boolean
  onSelect: () => void
  onHover: (on: boolean) => void
}) {
  const prioMeta = PRIORITY_META[incident.priorityLevel as PriorityLevel]
  const catMeta = CATEGORY_LABELS[incident.incidentCategory]

  return (
    <button
      type="button"
      tabIndex={-1}
      onClick={onSelect}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      className={`flex w-full flex-col gap-2 rounded-xl border p-3.5 text-left transition-all duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
        isDuress
          ? "border-red-500/50 bg-red-500/10 hover:bg-red-500/15"
          : active
            ? "border-foreground/25 bg-muted"
            : "border-border/70 bg-card hover:border-foreground/20 hover:bg-muted/50"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${prioMeta.badgeClass}`}
          >
            {prioMeta.shortLabel}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/70 px-2 py-0.5 text-[11px] font-medium text-foreground/90">
            <CategoryIcon category={incident.incidentCategory} className="size-3" />
            {catMeta.label}
          </span>
          {incident.needsOperatorReview && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-700 ring-1 ring-amber-500/40 dark:text-amber-300">
              NEEDS REVIEW
            </span>
          )}
          {incident.state !== "RESOLVED" && incident.coordinates?.capturedAt && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-300">
              <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" aria-hidden />
              LIVE GPS
            </span>
          )}
        </div>
        <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">
          {incident.state}
        </span>
      </div>

      {isDuress && (
        <div className="flex items-center gap-1.5 rounded-lg bg-red-600/20 px-2.5 py-1 text-[11px] font-semibold text-red-700 ring-1 ring-red-500/40 dark:text-red-200">
          <Siren className="size-3.5 shrink-0" aria-hidden />
          <span>DURESS PIN 9999 — Coerced Cancellation Escalation</span>
        </div>
      )}

      <div>
        <p className="truncate text-sm font-semibold tracking-tight text-foreground">
          {incident.victimName || "Unknown Subject"}{" "}
          <span className="font-normal text-muted-foreground">
            · {incident.victimPhone}
          </span>
        </p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {incident.fullAddress}
        </p>
      </div>

      {/* Tactical Flags */}
      {incident.tacticalFlags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {incident.tacticalFlags.slice(0, 3).map((flag) => {
            const meta = TACTICAL_FLAG_META[flag]
            return (
              <span
                key={flag}
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                  meta?.critical
                    ? "bg-red-500/15 text-red-700 dark:text-red-300"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {meta?.label ?? flag}
              </span>
            )
          })}
          {incident.tacticalFlags.length > 3 && (
            <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
              +{incident.tacticalFlags.length - 3} more
            </span>
          )}
        </div>
      )}

      {/* Assigned Responder Footer */}
      <div className="flex items-center justify-between border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <Radio className="size-3 text-sky-500" aria-hidden />
          {assignedUnit ? (
            <span className="font-medium text-foreground/90">
              Assigned: {assignedUnit.callsign} ({assignedUnit.state})
            </span>
          ) : incident.assignedResponderId ? (
            <span className="font-medium text-foreground/90">
              Assigned: {incident.assignedResponderId}
            </span>
          ) : (
            <span className="text-amber-600 dark:text-amber-400">
              Unassigned — click to dispatch unit
            </span>
          )}
        </span>
        <span className="font-mono text-[10px]">
          #{incident.incidentId.slice(-6)}
        </span>
      </div>
    </button>
  )
}
